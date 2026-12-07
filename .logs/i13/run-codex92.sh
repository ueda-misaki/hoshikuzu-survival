#!/bin/bash
cd ~/workspace/tools/codex-official
./node_modules/.bin/codex exec --dangerously-bypass-approvals-and-sandbox -C ~/workspace/hz-i13-bug -o ~/workspace/hoshikuzu-survival/.logs/i13/codex-run92-last.txt - < ~/workspace/hoshikuzu-survival/.logs/i13/instruction-92-bug.md > ~/workspace/hoshikuzu-survival/.logs/i13/codex-run92.log 2>&1
echo "exit=$?" >> ~/workspace/hoshikuzu-survival/.logs/i13/codex-run92.log
touch ~/workspace/hoshikuzu-survival/.logs/i13/run92.done
