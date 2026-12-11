# Claude-Scheduler
A Claude message scheduler for all Claude subscriptions (including free).

STEPS TO INSTALL:

1. Download the ClaudeScheduler.js file from the Main branch
2. Unzip claude-scheduler
3. Run:

   osascript -l JavaScript ~/Downloads/ClaudeScheduler.js

   in the terminal

5. Claude Scheduler should automatically open in the top right menu of your Mac

NOTES:
- Claude Scheduler will only work for Macbooks
- If you want to send a message when the Mac lid is closed (like overnight), then run:
  
  sudo pmset -a disablesleep 1
  
  in the terminal


REMEMBER:

Run:

sudo pmset -a disablesleep 0

if you ran the terminal command above to turn off disablesleep
