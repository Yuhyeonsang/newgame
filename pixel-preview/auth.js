export async function connect(observe, failed) {
  const response = await fetch('./firebase.web.json', {
    mode:'same-origin', cache:'no-store', credentials:'omit', redirect:'error'
  });
  if (!response.ok) throw new Error();
  const {apiKey,authDomain,projectId,appId} = await response.json();
  if (!projectId || authDomain !== projectId+'.firebaseapp.com') throw new Error();
  const base = 'https://www.gstatic.com/firebasejs/10.14.1/';
  const [app, sdk, db] = await Promise.all(['app','auth','firestore'].map(
    name => import(base+'firebase-'+name+'.js')
  ));
  const auth = sdk.getAuth(app.initializeApp({apiKey,authDomain,projectId,appId},'newgame-rift'));
  const store = db.getFirestore(auth.app);
  const ref = uid => db.doc(store,'riftSaves',uid);
  sdk.onAuthStateChanged(auth, user => observe(user?.uid), failed);
  return {
    uid: () => auth.currentUser?.uid,
    async read(uid) {
      const snap = await db.getDocFromServer(ref(uid));
      return snap.exists() ? snap.data() : null;
    },
    write(uid, update) {
      return db.runTransaction(store, async tx => {
        const doc = ref(uid);
        const snap = await tx.get(doc);
        const next = update(snap.exists() ? snap.data() : null);
        if (auth.currentUser?.uid !== uid) throw Error();
        tx.set(doc,next);
        return next;
      });
    },
    // 0.1.40 growth: the CURRENT user's Firebase ID token, only when it is still the given signed-in user. Returned to the
    // caller's local scope for one ticket POST header; never stored, logged or put in a URL.
    async token(uid) {
      const user = auth.currentUser;
      if (!user || user.uid !== uid) throw Error();
      const t = await user.getIdToken();
      if (auth.currentUser !== user) throw Error();
      return t;
    },
    login: () => sdk.signInWithPopup(auth,new sdk.GoogleAuthProvider()),
    logout: () => sdk.signOut(auth)
  };
}
