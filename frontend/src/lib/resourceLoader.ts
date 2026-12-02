/** One successful immutable resource per module lifetime; failures can be retried. */
export function createResourceLoader<T>(load:()=>Promise<T>){
  let pending:Promise<T>|null=null;
  return function get():Promise<T>{
    if(pending)return pending;
    // Start in a microtask so synchronous throws also clear the cache.
    const attempt=Promise.resolve().then(load);
    pending=attempt;
    attempt.catch(()=>{if(pending===attempt)pending=null;});
    return attempt;
  };
}
