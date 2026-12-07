cd "$(dirname "$0")"; fuser -k 8791/tcp >/dev/null 2>&1
(PROD=1 WORDS=$PWD/words-752.json ME=student@example.com NAME=遠藤 ALWAYS='' node gasmock.js > gas.log 2>&1 &); sleep 1.5
timeout 60 node api-always.js 2>&1 | tail -10
fuser -k 8791/tcp >/dev/null 2>&1; exit 0
