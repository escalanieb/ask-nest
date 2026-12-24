export default function StatusBar({ workspaceTeam }: { workspaceTeam?: string }) {
  return (
    <footer className="flex min-h-8 shrink-0 items-center justify-end border-t border-slate-200 bg-white px-3 xl:px-4 text-[11px] text-slate-400">
      <div className="flex min-w-0 flex-wrap items-center justify-end gap-x-3">
        <span>{workspaceTeam ? `${workspaceTeam} workspace` : "Communications Dashboard"}</span>
        <span className="h-3.5 w-px bg-slate-200" />
        <span>v0.1.0</span>
      </div>
    </footer>
  );
}
