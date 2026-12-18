cd "$(dirname "$0")"; fuser -k 8791/tcp >/dev/null 2>&1
(PROD=1 WORDS=$PWD/words-752.json ME=teacher@example.com NAME=笹川 node gasmock.js > gas.log 2>&1 &); sleep 1.5
timeout 120 node api-ghwatch.js 2>&1 | head -60
fuser -k 8791/tcp >/dev/null 2>&1; exit 0
