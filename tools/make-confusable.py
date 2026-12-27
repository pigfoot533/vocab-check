# 似た意味の単語の表を作る（app/dict/confusable.json）
#   ・ステップ1（穴うめの4択）：正解と似た意味の単語は、ほかの選択肢に出さない（正解が2つになるのを防ぐ）
#   ・書きのテスト（試練・抜き打ち・最終試験）：同じ最初の文字で書ける別解がある単語は、2文字目も見せる
# 使い方：python3 tools/make-confusable.py tests/words-752.json tests/words-advanced.json tests/words-advanced-l8.json
#   必要なもの：pip install nltk、WordNet（nltk_data/corpora/wordnet.zip。NLTK_DATA で場所を指定）
# 似た意味とみなすもの：
#   ① 和訳が同じ（「，」「、」で区切った1つが同じ）、または 和訳に同じ漢字2文字がある（例：修理する／修繕する）
#   ② WordNet で同じ意味のグループ（類義語）、すぐ上・すぐ下の意味（make と create）、似た形容詞（よく使う3つの意味まで）
# 書きのテストの別解は、和訳が似ている単語（①）と、WordNet のいちばんよく使う意味の類義語（よく使われる語）だけ
import json, re, sys, itertools
from nltk.corpus import wordnet as wn

words = {}
for f in sys.argv[1:]:
    for x in json.load(open(f, encoding='utf-8')):
        words.setdefault(x['word'], x.get('meaning', ''))

def ja_tokens(m):
    m = re.sub(r'[（(][^）)]*[）)]', '', m)            # かっこの中（補足）は見ない
    toks = [t.strip(' 〜~…') for t in re.split(r'[，,、;；/／・]', m)]
    toks = [re.sub(r'(する|な|に|の|を|が|と)$', '', t) for t in toks]
    return {t for t in toks if len(t) >= 2}
def kanji_bigrams(m):
    m = re.sub(r'[（(][^）)]*[）)]', '', m)
    out = set()
    for run in re.findall(r'[\u4e00-\u9fff々]{2,}', m):
        out |= {run[i:i + 2] for i in range(len(run) - 1)}
    return out
def jpos(m):  # 和訳の終わりから品詞（WordNet の n v a r）
    t = re.sub(r'[（(][^）)]*[）)]', '', m).split('，')[0].split('、')[0].strip()
    if re.search(r'(する|させる|れる|う|く|ぐ|す|つ|ぬ|ぶ|む|る)$', t): return 'v'
    if re.search(r'(な|い|的な|の)$', t): return 'a'
    if re.search(r'(に|く|て)$', t): return 'r'
    return 'n'

def syns(w, p=None, k=3):
    ss = wn.synsets(w.replace(' ', '_'))
    if p: ss = [s for s in ss if s.pos() == p or (p == 'a' and s.pos() == 's')]
    return ss[:k]  # よく使う意味だけ（めったに使わない意味で つながらないように）
def related(a, b):
    sa, sb = set(syns(a, jpos(words[a]))), set(syns(b, jpos(words[b])))
    if not sa or not sb: return False
    if sa & sb: return True
    for s in sa:
        near = set(s.hypernyms()) | set(s.hyponyms()) | set(s.similar_tos()) | set(s.also_sees())
        if near & sb: return True
    return False
JT = {w: ja_tokens(m) for w, m in words.items()}
KB = {w: kanji_bigrams(m) for w, m in words.items()}
conf = {w: set() for w in words}   # 4択で いっしょに出さない
jaconf = {w: set() for w in words} # 和訳が似ている（書きのテストの別解）
for a, b in itertools.combinations(words, 2):
    if a.lower() == b.lower(): continue
    ja = bool((JT[a] & JT[b]) or (KB[a] & KB[b]))
    if ja: jaconf[a].add(b); jaconf[b].add(a)
    if ja or related(a, b):
        conf[a].add(b); conf[b].add(a)

# 書きのテストの別解：同じ最初の文字で、似た意味の単語（単語リストの中）か、WordNet のいちばんよく使う意味の類義語（よく使われる語だけ）
def alt_same_first(w):
    f = w[0].lower(); p = jpos(words[w])
    alts = set(x for x in jaconf[w] if x[0].lower() == f and jpos(words[x]) == p)  # 品詞が同じ（maintain と maintenance は別にしない）
    ss = syns(w, jpos(words[w]), 1)
    for s in ss:
        for l in s.lemmas():
            n = l.name().replace('_', ' ')
            if n.lower() != w.lower() and n[0].lower() == f and l.count() > 0 and n.isalpha() and len(n) >= 3:
                alts.add(n)
    # 2文字目まで同じ別解（participate と participant など）は、2文字目を見せても区別できないので数えない
    return sorted(x for x in alts if len(x) > 1 and x[1].lower() != w[1].lower())

out = {}
for w in sorted(words):
    alts = alt_same_first(w)
    e = {}
    if conf[w]: e['x'] = sorted(conf[w])
    if alts and len(w) > 2 and w[1].isalpha(): e['two'] = alts[:5]
    if e: out[w] = e
# 手で足す組（tools/confusable-extra.json：{"正解の単語": ["選択肢に出さない単語", ...]}。例文によって別解になる組など）
import os
_ex = os.path.join(os.path.dirname(__file__), 'confusable-extra.json')
if os.path.exists(_ex):
    for w, lst in json.load(open(_ex, encoding='utf-8')).items():
        e = out.setdefault(w, {}); e['x'] = sorted(set(e.get('x', [])) | set(lst))
json.dump(out, open('app/dict/confusable.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('単語', len(words), '／似た意味の組がある', sum(1 for w in out if 'x' in out[w]), '／2文字目を見せる', sum(1 for w in out if 'two' in out[w]))
