import UIKit
import React
import React_RCTAppDelegate

/**
 * Owns the app's window under the UIKit scene-based life cycle, which the iOS 27
 * SDK requires — apps that only implement the legacy UIApplicationDelegate launch
 * path are terminated at startup ("UIScene life cycle is required for apps built
 * with this SDK").
 *
 * The React Native factory itself is life-cycle agnostic: it only needs a window
 * to mount into, so window creation and `startReactNative` moved here from
 * AppDelegate while the factory is still built there.
 *
 * URL handling also moves here. Under the scene life cycle UIKit no longer calls
 * `application(_:open:options:)`, so the `issieboard://` scheme and file imports
 * are handled by the scene callbacks below: a launch URL is passed to React Native
 * as the launch URL (`Linking.getInitialURL()`), a URL opened while the app runs is
 * posted to RCTLinkingManager's notification (`Linking.addEventListener('url')`).
 */
class SceneDelegate: UIResponder, UIWindowSceneDelegate {
  var window: UIWindow?

  func scene(
    _ scene: UIScene,
    willConnectTo session: UISceneSession,
    options connectionOptions: UIScene.ConnectionOptions
  ) {
    guard let windowScene = scene as? UIWindowScene else { return }
    guard let appDelegate = UIApplication.shared.delegate as? AppDelegate,
          let factory = appDelegate.reactNativeFactory else { return }

    let window = UIWindow(windowScene: windowScene)
    self.window = window

    // Determine which app mode based on bundle identifier
    let bundleId = Bundle.main.bundleIdentifier ?? ""
    print("🔍 Bundle ID: \(bundleId)")

    let moduleName: String
    if bundleId.contains("IssieVoice") {
      moduleName = "IssieVoice"
    } else if bundleId.contains("IssieCalc") {
      moduleName = "IssieCalc"
    } else {
      moduleName = "IssieBoardNG"
    }
    print("🎯 Loading module: \(moduleName)")

    // A launch URL arrives in the connection options rather than in launchOptions.
    // A file (an opened keyboard / backup) is handed to React Native as the launch
    // URL, which is what `Linking.getInitialURL()` reads: a 'url' event sent now
    // would be lost, since JS isn't listening yet.
    var launchOptions: [UIApplication.LaunchOptionsKey: Any]?
    if let url = connectionOptions.urlContexts.first?.url {
      if url.isFileURL {
        if let tempURL = appDelegate.securelyCopyToTemp(url: url) {
          launchOptions = [.url: tempURL]
        }
      } else {
        handle(url: url, options: [:])
      }
    }

    factory.startReactNative(
      withModuleName: moduleName,
      in: window,
      initialProperties: nil,
      launchOptions: launchOptions
    )
  }

  func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
    for context in URLContexts {
      handle(url: context.url, options: [:])
    }
  }

  func scene(
    _ scene: UIScene,
    continue userActivity: NSUserActivity
  ) {
    RCTLinkingManager.application(
      UIApplication.shared,
      continue: userActivity,
      restorationHandler: { _ in }
    )
  }

  /**
   * Shared by the cold-start and warm-start paths. Mirrors the routing that
   * `application(_:open:options:)` performed before the scene migration.
   */
  @discardableResult
  private func handle(url: URL, options: [UIApplication.OpenURLOptionsKey: Any]) -> Bool {
    print("App opened via URL: \(url)")

    // Handle issieboard:// URL scheme (keyboard extension logic)
    if url.scheme == "issieboard" {
      let bundleId = Bundle.main.bundleIdentifier ?? ""
      guard !bundleId.contains("IssieVoice") else {
        return false
      }

      if url.host == "settings" {
        if let components = URLComponents(url: url, resolvingAgainstBaseURL: false),
           let queryItems = components.queryItems,
           let keyboardParam = queryItems.first(where: { $0.name == "keyboard" })?.value {
          let preferences = KeyboardPreferences()
          preferences.setString(keyboardParam, forKey: "launch_keyboard")
          CFNotificationCenterPostNotification(
            CFNotificationCenterGetDarwinNotifyCenter(),
            CFNotificationName("com.issieboard.launchKeyboard" as CFString),
            nil, nil, true
          )
        }
      }
      return true
    }

    // Handle file URLs (import from share/open-with)
    if url.isFileURL {
      guard let appDelegate = UIApplication.shared.delegate as? AppDelegate,
            let tempURL = appDelegate.securelyCopyToTemp(url: url) else { return false }
      return sendToReactNative(url: tempURL)
    }

    return sendToReactNative(url: url)
  }

  /**
   * Emits the URL to JS (`Linking.addEventListener('url')`).
   * RCTLinkingManager.application(_:open:options:) does nothing in a scene-delegate app (it returns
   * NO when the Info.plist has a scene manifest), and RCTLinkingManager.scene(_:openURLContexts:) can
   * only forward the original URL, not the temp copy. So post the notification RCTLinkingManager
   * listens for (its postNotificationWithURL: is private).
   */
  @discardableResult
  private func sendToReactNative(url: URL) -> Bool {
    NotificationCenter.default.post(
      name: NSNotification.Name("RCTOpenURLNotification"),
      object: nil,
      userInfo: ["url": url.absoluteString]
    )
    return true
  }
}
