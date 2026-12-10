import { useEffect, useMemo, useState } from 'react';
import { CASES } from './data/cases';
import { AppShell } from './components/AppShell';
import { useRoute } from './state/router';
import { useProgress } from './state/progressStore';
import { dueCaseIds } from './lib/progress';
import { HomeScreen } from './screens/HomeScreen';
import { CasesScreen } from './screens/CasesScreen';
import { CaseScreen } from './screens/CaseScreen';
import { ReviewScreen } from './screens/ReviewScreen';
import { ExamScreen } from './screens/ExamScreen';
import { ProgressScreen } from './screens/ProgressScreen';

const IDS = new Set(CASES.map((c) => c.case_id));

/** Orologio che avanza ogni minuto: basta per scadenze del ripasso a giorni. */
function useNow() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    const onVisible = () => document.visibilityState === 'visible' && setNow(Date.now());
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);
  return now;
}

export default function App() {
  const route = useRoute();
  const now = useNow();
  const p = useProgress();
  const due = useMemo(() => dueCaseIds(p, now, IDS).length, [p, now]);
  const [examImmersive, setExamImmersive] = useState(false);

  const immersive = route.name === 'caso' || route.name === 'ripasso' || (route.name === 'esame' && examImmersive);

  return (
    <AppShell route={route} dueCount={due} immersive={immersive}>
      {route.name === 'home' && <HomeScreen now={now} />}
      {route.name === 'casi' && <CasesScreen now={now} />}
      {route.name === 'caso' && <CaseScreen caseId={route.caseId} />}
      {route.name === 'ripasso' && <ReviewScreen now={now} />}
      {route.name === 'esame' && <ExamScreen onImmersive={setExamImmersive} />}
      {route.name === 'progressi' && <ProgressScreen now={now} />}
    </AppShell>
  );
}
