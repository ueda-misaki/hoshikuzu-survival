#!/bin/bash
cd ~/workspace/tools/codex-official
./node_modules/.bin/codex exec --dangerously-bypass-approvals-and-sandbox -C ~/workspace/hz-i13-integ -o ~/workspace/hoshikuzu-survival/.logs/i13/codex-run94-last.txt - < ~/workspace/hoshikuzu-survival/.logs/i13/instruction-94-hud.md > ~/workspace/hoshikuzu-survival/.logs/i13/codex-run94.log 2>&1
echo "exit=$?" >> ~/workspace/hoshikuzu-survival/.logs/i13/codex-run94.log
touch ~/workspace/hoshikuzu-survival/.logs/i13/run94.done
