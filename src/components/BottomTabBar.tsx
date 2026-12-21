import { Compass, Library, Search } from 'lucide-react';
import { useKansoStore, type MainTab } from '../store/useKansoStore';

const TABS: Array<{ id: MainTab; label: string; icon: typeof Compass }> = [
  { id: 'listen', label: 'Listen Now', icon: Compass },
  { id: 'library', label: 'Library', icon: Library },
  { id: 'search', label: 'Search', icon: Search },
];

export function BottomTabBar() {
  const { activeTab, setActiveTab } = useKansoStore();

  return (
    <nav
      className="kanso-glass border-t px-4 pt-2"
      style={{
        borderColor: 'var(--kanso-hairline)',
        paddingBottom: 'max(10px, env(safe-area-inset-bottom))',
      }}
      aria-label="Main navigation"
    >
      <div className="flex items-center justify-around max-w-md mx-auto">
        {TABS.map(({ id, label, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className="flex flex-col items-center gap-1 px-4 py-1 transition-colors cursor-pointer"
              style={{ color: active ? 'var(--kanso-accent)' : 'var(--kanso-text-tertiary)' }}
              aria-current={active ? 'page' : undefined}
            >
              <Icon className="w-5.5 h-5.5" strokeWidth={active ? 2.2 : 1.75} />
              <span className="text-[10.5px] font-medium tracking-tight">{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
