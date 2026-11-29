import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';
import { getAppScrollTop, scrollAppToTop } from '@/lib/appScroll';
import { MotionConfig } from 'framer-motion';
import { PickemHUD } from './PickemHUD';
import { PickemBoot } from './PickemBoot';
import { PickemCommandNav } from './PickemCommandNav';
import './nfl-shell.css';

export function PickemLayout({ children }: { children: ReactNode }) {
  const { pathname, hash } = useLocation();
  const navigation = useNavigationType();
  const lastPage = useRef<string>();

  useLayoutEffect(() => {
    if (lastPage.current === pathname) return;
    lastPage.current = pathname;
    if (navigation === 'PUSH' && !hash && getAppScrollTop() > 0) scrollAppToTop();
  }, [pathname, hash, navigation]);

  return (
    <MotionConfig reducedMotion="user">
      <div className="pk-mode nfl-game-shell">
        <a className="nfl-skip-link" href="#nfl-game-main">Skip to game content</a>
        <header className="nfl-shell-header">
          <div className="nfl-shell-rail">
            <PickemHUD />
            <PickemCommandNav />
          </div>
          <PickemBoot />
        </header>
        <main id="nfl-game-main" tabIndex={-1} className="nfl-command nfl-command-main nfl-shell-body">
          {children}
        </main>
      </div>
    </MotionConfig>
  );
}
