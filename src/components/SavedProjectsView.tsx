import { FolderOpen, Plus, Search, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { StartupProjectSummary } from '../../shared/types';

interface SavedProjectsViewProps {
  projects: StartupProjectSummary[];
  activeProjectId: string | null;
  onSelectProject: (id: string) => void;
  onDeleteProject: (id: string) => Promise<void>;
  onCreateNew: () => void;
}

export function SavedProjectsView({
  projects,
  activeProjectId,
  onSelectProject,
  onDeleteProject,
  onCreateNew,
}: SavedProjectsViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'investor_ready' | 'in_progress'>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filtered = projects.filter((p) => {
    const matchesSearch =
      !search.trim() ||
      p.title.toLowerCase().includes(search.toLowerCase()) ||
      p.rawIdea.toLowerCase().includes(search.toLowerCase()) ||
      p.targetIndustry.toLowerCase().includes(search.toLowerCase());
    const matchesStatus =
      statusFilter === 'all'
        ? true
        : statusFilter === 'investor_ready'
          ? p.completedAgents.length === 8
          : p.completedAgents.length < 8;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
      <div className="h-[3px] w-full indian-accent-strip" />

      {/* Header + Toolbar combined cleanly without stacked separate boxes */}
      <div className="px-5 py-4 border-b border-stone-200 hero-indian-surface flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-mono text-green-700 font-semibold">
            SQLite Persistent Venture Library
          </p>
          <h1 className="mt-0.5 text-xl font-bold tracking-tight text-stone-900">
            Saved Startup Projects
          </h1>
          <p className="mt-0.5 text-xs sm:text-sm text-stone-600">
            All startup concepts, version snapshots, verified research links, and agent logs persist
            locally.
          </p>
        </div>
        <button
          type="button"
          onClick={onCreateNew}
          className="btn-primary-gradient inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white rounded-lg whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          New Startup
        </button>
      </div>

      {/* Inline Filter Toolbar */}
      <div className="px-5 py-3 border-b border-stone-200 bg-[#FAF9F5] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by startup name, idea, or industry..."
            className="w-full pl-9 pr-3 py-1.5 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-pink-600"
          />
        </div>

        <div className="inline-flex items-center gap-1 p-0.5 bg-white border border-stone-200 rounded-lg self-start">
          {(
            [
              { id: 'all', label: `All (${projects.length})` },
              { id: 'investor_ready', label: 'Investor Ready (8/8)' },
              { id: 'in_progress', label: 'In Progress' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                statusFilter === tab.id
                  ? 'bg-pink-700 text-white'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="p-10 text-center">
          <FolderOpen className="w-8 h-8 text-amber-500 mx-auto" />
          <h3 className="mt-2.5 text-base font-bold text-stone-900">
            {projects.length === 0
              ? 'No saved startup projects yet'
              : 'No projects match your filter'}
          </h3>
          <p className="mt-1 text-sm text-stone-500">
            {projects.length === 0
              ? 'Create your first startup idea to launch the 8-agent LangGraph builder.'
              : 'Try adjusting your search query or status filter.'}
          </p>
          {projects.length === 0 && (
            <button
              type="button"
              onClick={onCreateNew}
              className="mt-4 btn-primary-gradient inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-semibold text-white rounded-lg"
            >
              <Plus className="w-4 h-4" />
              Create Startup
            </button>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-stone-200 bg-white text-xs font-semibold text-stone-500">
                <th className="py-3 px-5">Startup Project</th>
                <th className="py-3 px-4">Industry</th>
                <th className="py-3 px-4 text-right">Version</th>
                <th className="py-3 px-4 text-right">Progress</th>
                <th className="py-3 px-4 text-right">Updated</th>
                <th className="py-3 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {filtered.map((proj) => {
                const isCurrent = proj.id === activeProjectId;
                const pct = Math.round((proj.completedAgents.length / 8) * 100);
                return (
                  <tr
                    key={proj.id}
                    className={
                      isCurrent ? 'bg-pink-50/40' : 'hover:bg-[#FAF9F5] transition-colors'
                    }
                  >
                    <td className="py-3 px-5">
                      <button
                        type="button"
                        onClick={() => onSelectProject(proj.id)}
                        className="text-left group"
                      >
                        <div className="font-semibold text-stone-900 group-hover:text-pink-700">
                          {proj.title}
                          {isCurrent && (
                            <span className="ml-2 text-xs font-mono text-pink-700 font-semibold">
                              · Active
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-stone-500 line-clamp-1 max-w-md mt-0.5">
                          {proj.rawIdea}
                        </div>
                      </button>
                    </td>
                    <td className="py-3 px-4 text-xs text-stone-600 whitespace-nowrap">
                      {proj.targetIndustry}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-stone-700">
                      v{proj.currentVersion}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex flex-col items-end gap-1">
                        <span className="font-mono text-xs tabular-nums font-semibold text-green-700">
                          {proj.completedAgents.length} / 8
                        </span>
                        <div className="w-16 h-1.5 bg-stone-200 rounded-full overflow-hidden">
                          <div
                            className="h-full indian-accent-strip rounded-full"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-stone-500 whitespace-nowrap">
                      {new Date(proj.updatedAt).toLocaleDateString()}
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectProject(proj.id)}
                          className="px-3 py-1 text-xs font-semibold text-pink-800 bg-pink-50 border border-pink-200 rounded-md hover:bg-pink-100"
                        >
                          Open
                        </button>
                        {confirmDeleteId === proj.id ? (
                          <button
                            type="button"
                            onClick={async () => {
                              await onDeleteProject(proj.id);
                              setConfirmDeleteId(null);
                            }}
                            className="px-2.5 py-1 text-xs font-semibold text-white bg-rose-700 rounded-md hover:bg-rose-800"
                          >
                            Confirm Delete
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(proj.id)}
                            title="Delete project"
                            className="p-1.5 text-stone-400 hover:text-rose-700 rounded-md hover:bg-rose-50"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
