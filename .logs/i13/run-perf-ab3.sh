#!/bin/bash
cd ~/workspace/hz-i13-integ
L=~/workspace/hoshikuzu-survival/.logs/i13
node tools/perf-profile.mjs "file:///home/hatch/workspace/hz-i13-integ/index.html?demo=&perf=" --density --out $L/perf-integ-density3.json > $L/perf-integ-density3.log 2>&1
node tools/perf-profile.mjs "file:///home/hatch/workspace/hz-i13-pristine/index.html?demo=&perf=" --density --out $L/perf-pristine-density3.json > $L/perf-pristine-density3.log 2>&1
node tools/perf-profile.mjs "file:///home/hatch/workspace/hz-i13-integ/index.html?demo=&perf=" --out $L/perf-integ-rep3.json > $L/perf-integ-rep3.log 2>&1
node tools/perf-profile.mjs "file:///home/hatch/workspace/hz-i13-pristine/index.html?demo=&perf=" --out $L/perf-pristine-rep3.json > $L/perf-pristine-rep3.log 2>&1
touch $L/perf3.done
