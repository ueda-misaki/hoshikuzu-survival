#!/bin/bash
cd ~/workspace/tools/codex-official
./node_modules/.bin/codex exec --dangerously-bypass-approvals-and-sandbox -C ~/workspace/hz-i13-anim -o ~/workspace/hoshikuzu-survival/.logs/i13/codex-run93-last.txt - < ~/workspace/hoshikuzu-survival/.logs/i13/instruction-93-anim.md > ~/workspace/hoshikuzu-survival/.logs/i13/codex-run93.log 2>&1
echo "exit=$?" >> ~/workspace/hoshikuzu-survival/.logs/i13/codex-run93.log
touch ~/workspace/hoshikuzu-survival/.logs/i13/run93.done
