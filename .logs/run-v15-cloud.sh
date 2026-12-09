#!/bin/bash
cd ~/workspace/hoshikuzu-survival
date -Iseconds > .logs/v15-cloud-start.txt
~/workspace/tools/codex-official/node_modules/.bin/codex exec --cloud - < .logs/v15-prompt.txt > .logs/v15-cloud-run1.log 2>&1
echo "exit=$?" >> .logs/v15-cloud-run1.log
date -Iseconds > .logs/v15-cloud-run1.done
