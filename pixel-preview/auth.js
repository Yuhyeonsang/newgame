export async function connect(observe, failed) {
  const response = await fetch('./firebase.web.json', {
    mode:'same-origin', cache:'no-store', credentials:'omit', redirect:'error'
  });
  if (!response.ok) throw new Error();
  const {apiKey,authDomain,projectId,appId} = await response.json();
  if (!projectId || authDomain !== projectId+'.firebaseapp.com') throw new Error();
  const base = 'https://www.gstatic.com/firebasejs/10.14.1/';
  const [app, sdk] = await Promise.all(['app','auth'].map(
    name => import(base+'firebase-'+name+'.js')
  ));
  const auth = sdk.getAuth(app.initializeApp({apiKey,authDomain,projectId,appId},'newgame-rift'));
  sdk.onAuthStateChanged(auth, user => observe(Boolean(user)), failed);
  return {
    login: () => sdk.signInWithPopup(auth,new sdk.GoogleAuthProvider()),
    logout: () => sdk.signOut(auth)
  };
}
