'use client';

import { cn } from '@/lib/utils';
import { useState, useEffect } from 'react';
import { useSearchParams, useRouter, usePathname } from 'next/navigation';

interface Tab {
  id: string;
  label: string;
  content: React.ReactNode;
}

interface TabsProps {
  tabs: Tab[];
  defaultTab?: string;
  className?: string;
  /** When set, syncs active tab to ?<paramName>=<tabId> in the URL. */
  urlParam?: string;
}

export function Tabs({ tabs, defaultTab, className, urlParam }: TabsProps) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const urlTab = urlParam ? searchParams.get(urlParam) : null;
  const initialTab = urlTab || defaultTab || tabs[0]?.id;
  const [activeTab, setActiveTab] = useState(initialTab);

  // Sync from URL on mount and when URL changes
  useEffect(() => {
    if (urlParam) {
      const param = searchParams.get(urlParam);
      if (param && tabs.some((t) => t.id === param)) {
        setActiveTab(param);
      }
    }
  }, [searchParams, urlParam, tabs]);

  function handleTabChange(tabId: string) {
    setActiveTab(tabId);
    if (urlParam) {
      const params = new URLSearchParams(searchParams.toString());
      params.set(urlParam, tabId);
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    }
  }

  const activeContent = tabs.find((tab) => tab.id === activeTab)?.content;

  return (
    <div className={className}>
      <TabBar
        tabs={tabs.map((t) => ({ id: t.id, label: t.label }))}
        activeTab={activeTab}
        onTabChange={handleTabChange}
      />
      <div className="pt-6">{activeContent}</div>
    </div>
  );
}

interface TabBarItem {
  id: string;
  label: string;
}

interface TabBarProps {
  tabs: TabBarItem[];
  activeTab: string;
  onTabChange: (id: string) => void;
  className?: string;
}

/** Controlled tab bar (buttons only, no content panel). */
export function TabBar({ tabs, activeTab, onTabChange, className }: TabBarProps) {
  return (
    <div className={cn('flex border-b border-border', className)}>
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          className={cn(
            'px-4 py-2.5 text-sm font-medium transition-colors border-b-2 -mb-px',
            activeTab === tab.id
              ? 'border-primary text-primary'
              : 'border-transparent text-text-secondary hover:text-text-primary hover:border-border',
          )}
          onClick={() => onTabChange(tab.id)}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
