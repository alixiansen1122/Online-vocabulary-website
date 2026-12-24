export function viewedWords(words, viewed) {
  const seen = new Set();
  return words.filter(word => {
    const key = word.term.trim().toLowerCase();
    if (!viewed[word.id] || !key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function reviewGroups(pool, size, random) {
  const deck = pool.slice();
  if (random) {
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
  }
  const groups = [];
  for (let i = 0; i < deck.length; i += size) groups.push(deck.slice(i, i + size));
  return groups;
}
