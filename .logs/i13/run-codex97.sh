#!/bin/bash
cd ~/workspace/tools/codex-official
./node_modules/.bin/codex exec --dangerously-bypass-approvals-and-sandbox -C ~/workspace/hz-i13-integ -o ~/workspace/hoshikuzu-survival/.logs/i13/codex-run97-last.txt - < ~/workspace/hoshikuzu-survival/.logs/i13/instruction-97-gpt-fixes.md > ~/workspace/hoshikuzu-survival/.logs/i13/codex-run97.log 2>&1
echo "exit=$?" >> ~/workspace/hoshikuzu-survival/.logs/i13/codex-run97.log
touch ~/workspace/hoshikuzu-survival/.logs/i13/run97.done
