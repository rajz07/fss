// Firebase backend: Email/password Auth + Realtime Database.
const V = '10.12.2';

export async function makeFirebase(config) {
  const { initializeApp } = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`);
  const A = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-auth.js`);
  const D = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-database.js`);
  const app = initializeApp(config);
  const auth = A.getAuth(app);
  const db = D.getDatabase(app);
  const ref = (p) => D.ref(db, p);

  return {
    uid: () => auth.currentUser?.uid || null,
    email: () => auth.currentUser?.email || '',
    onUser: (cb) => A.onAuthStateChanged(auth, (u) => cb(u ? { uid: u.uid, name: u.displayName || '', email: u.email } : null)),
    async signUp(name, email, password) {
      const cred = await A.createUserWithEmailAndPassword(auth, email, password);
      await A.updateProfile(cred.user, { displayName: name });
      await D.set(ref(`users/${cred.user.uid}`), { name, createdAt: Date.now() });
      return { uid: cred.user.uid, name, email };
    },
    signIn: (email, password) => A.signInWithEmailAndPassword(auth, email, password),
    signOut: () => A.signOut(auth),
    resetPassword: (email) => A.sendPasswordResetEmail(auth, email),
    async get(p) { const s = await D.get(ref(p)); return s.exists() ? s.val() : null; },
    set: (p, v) => D.set(ref(p), v),
    update: (u) => D.update(ref('/'), u),
    push: (p, v) => D.push(ref(p), v),
    on: (p, cb) => D.onValue(ref(p), (s) => cb(s.val()), (err) => console.warn('No access to', p, err.message)),
  };
}
