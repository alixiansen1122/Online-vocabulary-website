// Keep catalog and imported books immutable. Save membership separately, keyed by
// both IDs, so a removal never affects a different book or the word's study history.
export const lookupKey = term => term.trim().toLowerCase().replace(/’/g,"'").replace(/\s+/g," ");
export const markKey = (book,id) => JSON.stringify([book,id]);

export function destination(books, id) {
  return books.find(book=>book.id===id) || books.find(book=>book.id==="favorites");
}
export function includesWord(state,book,id) {
  return book==="favorites" ? state.favorites.includes(id) : !!state.bookMarks[markKey(book,id)];
}
export function changeMark(state,book,id,added=!includesWord(state,book,id)) {
  if(book==="favorites") {
    const ids=new Set(state.favorites);
    if(added) ids.add(id);
    else ids.delete(id);
    return {...state,favorites:[...ids]};
  }
  const bookMarks={...state.bookMarks};
  const key=markKey(book,id);
  if(added) bookMarks[key]=true;
  else delete bookMarks[key];
  return {...state,bookMarks};
}
export function saveLookup(state,book,word,added) {
  if(added && word.id.startsWith("lookup:") && !state.lookupWords[word.id]?.meaning) {
    state={...state,lookupWords:{...state.lookupWords,[word.id]:word}};
  }
  return changeMark(state,book,word.id,added);
}

export function groupMarks(marks) {
  const byBook=new Map();
  for(const key of Object.keys(marks)) {
    const [book,id]=JSON.parse(key);
    if(!byBook.has(book)) byBook.set(book,[]);
    byBook.get(book).push(id);
  }
  return byBook;
}

export function withNotebooks(books,notebooks,grouped,byId) {
  const result=books.map(book=>{
    const ids=grouped.get(book.id);
    if(!ids?.length) return book;
    const original=new Set(book.words.map(w=>w.id));
    const words=ids.filter(id=>!original.has(id)).map(id=>byId.get(id)).filter(Boolean);
    if(!words.length)return book;
    const chapter={id:"saved-"+book.id,title:"收藏补充",words};
    return {...book,chapters:[...book.chapters,chapter],words:[...book.words,...words],total:book.total+words.length};
  });
  for(const [id,title] of Object.entries(notebooks)) {
    const words=(grouped.get(id)||[]).map(id=>byId.get(id)).filter(Boolean);
    result.push({id,title,notebook:true,words,total:words.length,
      chapters:words.length?[{id,title,words}]:[],emptyText:"还没有收藏生词"});
  }
  return result;
}