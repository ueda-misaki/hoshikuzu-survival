#!/bin/bash
cd ~/workspace/hz-i13-integ
export PUPPETEER_EXECUTABLE_PATH=/opt/hatch/bin/hatch-chromium-sandbox
export HOSHIKUZU_SCREENSHOTS=~/workspace/hoshikuzu-survival/.logs/i13/shots
node tests/regression.mjs > ~/workspace/hoshikuzu-survival/.logs/i13/regression-final.log 2>&1
echo "exit=$?" >> ~/workspace/hoshikuzu-survival/.logs/i13/regression-final.log
touch ~/workspace/hoshikuzu-survival/.logs/i13/final-regression.done
