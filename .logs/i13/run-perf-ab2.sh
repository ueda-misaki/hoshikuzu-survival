#!/bin/bash
cd ~/workspace/hz-i13-integ
L=~/workspace/hoshikuzu-survival/.logs/i13
node tools/perf-profile.mjs "file:///home/hatch/workspace/hz-i13-integ/index.html?demo=&perf=" --out $L/perf-integ-rep2.json > $L/perf-integ-rep2.log 2>&1
node tools/perf-profile.mjs "file:///home/hatch/workspace/hz-i13-pristine/index.html?demo=&perf=" --out $L/perf-pristine-rep2.json > $L/perf-pristine-rep2.log 2>&1
node tools/perf-profile.mjs "file:///home/hatch/workspace/hz-i13-integ/index.html?demo=&perf=" --density --out $L/perf-integ-density2.json > $L/perf-integ-density2.log 2>&1
node tools/perf-profile.mjs "file:///home/hatch/workspace/hz-i13-pristine/index.html?demo=&perf=" --density --out $L/perf-pristine-density2.json > $L/perf-pristine-density2.log 2>&1
touch $L/perf2.done
