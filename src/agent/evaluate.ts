export function evaluate(ids: string[], first: Map<string, boolean>) {
  const missed = ids.filter(id => first.get(id) === false);
  const unanswered = ids.filter(id => !first.has(id));
  const answered = ids.length - unanswered.length;
  const correct = answered - missed.length;
  return { missed, unanswered, answered, correct,
    reinforce: answered >= 5 && correct / answered < 0.6 };
}
export function rememberFirst(first: Map<string, boolean>, id: string, correct: boolean) {
  return first.has(id) ? first : new Map(first).set(id, correct);
}
