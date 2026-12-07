#!/bin/bash
cd ~/workspace/hz-i13-integ
L=~/workspace/hoshikuzu-survival/.logs/i13
node tools/perf-profile.mjs "file:///home/hatch/workspace/hz-i13-pristine/index.html?demo=&perf=" --out $L/perf-pristine-rep.json > $L/perf-pristine-rep.log 2>&1
node tools/perf-profile.mjs "file:///home/hatch/workspace/hz-i13-pristine/index.html?demo=&perf=" --density --out $L/perf-pristine-density.json > $L/perf-pristine-density.log 2>&1
node tools/perf-profile.mjs "file:///home/hatch/workspace/hz-i13-integ/index.html?demo=&perf=" --out $L/perf-integ-rep.json > $L/perf-integ-rep.log 2>&1
node tools/perf-profile.mjs "file:///home/hatch/workspace/hz-i13-integ/index.html?demo=&perf=" --density --out $L/perf-integ-density.json > $L/perf-integ-density.log 2>&1
touch $L/perf.done
