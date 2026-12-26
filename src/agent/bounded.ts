// CloudBase callFunction cannot abort a request already sent. Stop waiting and discard late responses.
export function bounded<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  signal.throwIfAborted();
  return new Promise((resolve,reject)=>{
    const stop = () => reject(signal.reason);
    signal.addEventListener("abort",stop,{once:true});
    work.then(resolve,reject).finally(()=>signal.removeEventListener("abort",stop));
  });
}
