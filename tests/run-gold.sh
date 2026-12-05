cd "$(dirname "$0")"; fuser -k 8791/tcp >/dev/null 2>&1
(PROD=1 LIMIT=40 WORDS=$PWD/words-752.json ME=teacher@example.com NAME=笹川 node gasmock.js > gas.log 2>&1 &); sleep 1.5
timeout 300 node api-gold.js 2>&1 | tail -25
fuser -k 8791/tcp >/dev/null 2>&1; exit 0
