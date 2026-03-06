To Run the server now
Install Docker Desktop for ur device.
Run in CMD: docker compose up --build
Env key needed: DB_KEY=Group4IsTheBest
^ I have left env in the repo but theoretically shouldnt be here.
First run will take a few mins after that it will compile very fast.

Local run (no Docker):
Run in CMD: TELEGRAM_BOT_TOKEN=8653533331:AAEGYtmMt-pHkJYmxEczFrkRlnT-vgTroSc DB_KEY=Group4IsTheBest node webserver.js


PID=$(lsof -i :3000 -sTCP:LISTEN -t | head -n 1)
ps eww -p "$PID" | grep -o "TELEGRAM_BOT_TOKEN=[^ ]*" | wc -c