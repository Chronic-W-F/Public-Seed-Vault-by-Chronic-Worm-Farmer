import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import {
  getAuth,
  onAuthStateChanged,
  signOut,
} from 'firebase/auth';
import {
  getFirestore,
  collection,
  query,
  where,
  getDocs,
  getDocsFromServer,
} from 'firebase/firestore';
import { app } from '../firebase';
import Navbar from '../components/Navbar';

export default function HomePage() {
  const auth = getAuth(app);
  const db = getFirestore(app);
  const router = useRouter();

  const [user, setUser] = useState(null);
  const [seeds, setSeeds] = useState([]);
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupStatus, setBackupStatus] = useState('');

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        setUser(firebaseUser);
        const q = query(
          collection(db, 'publicSeeds'),
          where('userId', '==', firebaseUser.uid)
        );
        const snapshot = await getDocs(q);
        const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        setSeeds(data);
      } else {
        router.push('/login');
      }
    });

    return () => unsubscribe();
  }, []);

  const downloadInventoryBackup = async () => {
    const owner = auth.currentUser;
    if (!owner || owner.uid !== user?.uid || backupBusy) return;
    setBackupBusy(true);
    setBackupStatus('Preparing your inventory backup…');
    try {
      const ownSeeds = query(collection(db, 'publicSeeds'), where('userId', '==', owner.uid));
      const snapshot = await getDocsFromServer(ownSeeds);
      if (auth.currentUser !== owner) {
        setBackupStatus('Your sign-in changed. No backup was downloaded.');
        return;
      }
      const records = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }));
      if (!records.length) {
        setBackupStatus('This signed-in vault has no entries to back up.');
        return;
      }
      if (records.some(record => record.userId !== owner.uid)) throw new Error('Inventory owner mismatch');
      const date = new Date().toISOString();
      const backup = { format: 'CWG-VAULT-V1-INVENTORY', version: 1, exportedAt: date, ownerId: owner.uid, count: records.length, records };
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'seed-vault-v1-backup-' + date.slice(0, 10) + '.json';
      document.body.append(link);
      try { link.click(); } finally {
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      }
      setBackupStatus('Download requested for ' + records.length + ' entries. Check your Downloads folder for the .json file.');
    } catch {
      setBackupStatus('Could not download your backup. Stay signed in, check your connection, and try again.');
    } finally {
      setBackupBusy(false);
    }
  };

  // ✅ Unique counts using Set()
  const uniqueBreeders = new Set(seeds.map(seed => seed.breeder));
  const uniqueStrains = new Set(seeds.map(seed => seed.strain));
  const breederCount = uniqueBreeders.size;
  const strainCount = uniqueStrains.size;

  // ✅ Type counts
  const photoCount = seeds.filter(seed => String(seed.type ?? '').toLowerCase() === 'photo').length;
  const autoCount = seeds.filter(seed => String(seed.type ?? '').toLowerCase() === 'auto').length;

  return (
    <div className="min-h-screen bg-[url('/vault-bg.jpg')] bg-cover bg-center p-4 flex flex-col items-center">
      <Navbar currentPage="home" />
      <div className="bg-white/80 backdrop-blur-md rounded-lg shadow-lg p-6 w-full max-w-3xl mt-6 text-center">
        <h1 className="text-4xl font-black mb-2">CHRONIC SEED VAULT</h1>

        <p className="text-lg mb-4">Secure your genetics. Search your stash.</p>

        {/* 🌱 Stat Block - FINAL ICON SET */}
        <p className="text-xl mb-1">🧪 {breederCount} Unique Breeders</p>
        <p className="text-xl mb-1">🧬 {strainCount} Unique Strains</p>
        <p className="text-xl mb-1">🌞 {photoCount} Photoperiods</p>
        <p className="text-xl mb-4">⚡ {autoCount} Autoflowers</p>

        {user && (
          <div className="my-5">
            <button
              type="button"
              className="rounded-lg bg-green-700 px-5 py-3 font-semibold text-white hover:bg-green-800 disabled:opacity-50"
              onClick={downloadInventoryBackup}
              disabled={backupBusy}
            >
              {backupBusy ? 'Preparing backup…' : 'Download inventory backup'}
            </button>
            <p className="mt-2 text-sm text-gray-800">Saves a private JSON copy of your whole V1 inventory, including notes.</p>
            <p className="mt-2 text-sm font-semibold" role="status">{backupStatus}</p>
          </div>
        )}

        {user && (
          <section className="my-5 rounded-lg border border-green-300 bg-green-50 p-4" aria-label="Seed Vault V2">
            <h2 className="mb-2 text-xl font-bold text-gray-900">Version 2 is ready</h2>
            <a
              href="https://public-seed-vault-2-cwf.courteouscarnation8.chatgpt.site"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Start here: Open Seed Vault V2 in a new tab"
              className="inline-block rounded-lg bg-black px-5 py-3 font-semibold text-white hover:bg-gray-800"
            >
              Start here
            </a>
            <p className="mt-2 text-sm text-gray-800">
              V1 stays open. Sign in to V2 with the same vault account, then choose
              Bring over version one seeds to copy your inventory when you're ready.
            </p>
          </section>
        )}

        <h2 className="text-2xl font-semibold mb-2">💡 Vault Tips</h2>
        <ul className="text-left list-disc list-inside text-gray-800">
          <li>You can search by strain, breeder, type, sex, or notes.</li>
          <li>Use “Unknown” for breeder if not sure — don’t skip it.</li>
          <li>Type = Photo or Auto. Sex = Reg or Fem.</li>
          <li>Log packs as you get them so your vault stays organized.</li>
        </ul>
      </div>
    </div>
  );
}
