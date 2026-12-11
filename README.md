# Claude-Scheduler
A Claude message scheduler for all Claude subscriptions (including free).

1. Download Claude Scheduler.zip and double-click it to unzip. You get a folder called Claude Scheduler containing ClaudeScheduler.js and install.sh.
2. Open Terminal (⌘Space, type "Terminal").
3. Type cd  with a trailing space, drag the Claude Scheduler folder into the Terminal window, and press Return.
4. Run ./install.sh. You should see "Installed."
5. After a few seconds, the ⏰ appears at the right of your menu bar.
6. When macOS asks, allow Accessibility for osascript, and allow Automation for System Events and Claude. You can also set these under System Settings > Privacy & Security.

NOTES:

- Claude Scheduler will only work for Macbooks
- If you want to send a message when the Mac lid is closed (like overnight), then run:
  
  sudo pmset -a disablesleep 1
  
  in the terminal


REMEMBER:

Run:

sudo pmset -a disablesleep 0

if you ran the terminal command above to turn off disablesleep
