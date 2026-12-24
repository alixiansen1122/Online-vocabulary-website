import test from "node:test";
import assert from "node:assert/strict";
import { viewedWords, reviewGroups } from "./meaningReview.js";

test("only viewed entries of this book, unique terms in book order", () => {
  const words = ["Cat","Dog","CAT","bird"].map((term,id)=>({term,id}));
  assert.deepEqual(viewedWords(words, {0:4,2:2,3:1,4:5}), [words[0],words[3]]);
  assert.deepEqual(viewedWords(words, {}), []);
});
test("ordered and random decks cover every word once, with a shorter last group", () => {
  const pool = Object.freeze(Array.from({length:63}, (_,i)=>i));
  for (const size of [20,30]) {
    const ordered = reviewGroups(pool,size,false);
    assert.deepEqual(ordered.flat(),pool);
    assert.equal(ordered.at(-1).length,3);
    const random = reviewGroups(pool,size,true);
    assert.deepEqual(random.map(g=>g.length),ordered.map(g=>g.length));
    assert.deepEqual(random.flat().sort((a,b)=>a-b),pool);
    assert.deepEqual(reviewGroups([],size,true),[]);
    assert.deepEqual(reviewGroups([1],size,true),[[1]]);
  }
});
