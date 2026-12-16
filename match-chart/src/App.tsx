import { useMemo, useState } from 'react';
import { DICTS, I18nContext, type Lang, detectLang } from './i18n';
import { useRoute } from './router';
import { Home } from './screens/Home';
import { Setup } from './screens/Setup';
import { Live } from './screens/Live';
import { Detail } from './screens/Detail';
import { Help } from './screens/Help';

export default function App() {
  const [lang, setLangState] = useState<Lang>(detectLang);
  const route = useRoute();

  const i18n = useMemo(
    () => ({
      lang,
      t: DICTS[lang],
      setLang: (l: Lang) => {
        localStorage.setItem('lang', l);
        document.documentElement.lang = l;
        setLangState(l);
      },
    }),
    [lang],
  );

  let screen;
  switch (route.name) {
    case 'new': screen = <Setup />; break;
    case 'live': screen = <Live />; break;
    case 'match': screen = <Detail id={route.id} />; break;
    case 'help': screen = <Help />; break;
    default: screen = <Home />;
  }

  return (
    <I18nContext.Provider value={i18n}>
      <div className="app">{screen}</div>
    </I18nContext.Provider>
  );
}
