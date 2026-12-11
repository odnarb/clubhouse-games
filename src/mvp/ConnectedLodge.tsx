import { useCallback, useEffect, useState } from "react";
import { isActiveTable } from "../../shared/active-table";
import type { Me, Member, SocialSnapshot, TableSummary } from "../../shared/protocol";
import { IconBell, IconFlame, IconLive, IconTables, IconTrophy } from "../fireside/icons";
import { LodgeLayout, LodgeProfileButton, ResumeCard } from "../fireside/LodgeLayout";
import { Avatar, memberPortrait, RowList, SectionTitle, Sheet, TextAction } from "../fireside/ui";
import { ConnectedInbox } from "./ConnectedInbox";
import type { Tab } from "../online/world";
import { ClubApi } from "./api";
import { AppDownloadTeaser } from "./AppDownloads";
import { CreateTable, TableRow, useQuickMatch, type TableView } from "./screens";
import { ErrorNotice, useRemote } from "./ui";
import { ScheduledTime } from "./TournamentSchedule";

export function ConnectedLodge({
  inboxArrival,
  onInboxConsumed,
  api,
  me,
  social,
  socialError,
  onRetrySocial,
  onOpen,
  onTab,
  onOpenTournament,
  onOpenFriend,
}: {
  inboxArrival?: number;
  onInboxConsumed?: () => void;
  api: ClubApi;
  me: Me;
  social: SocialSnapshot | null;
  socialError: string | null;
  onRetrySocial: () => void;
  onOpen: (id: string) => void;
  onTab: (tab: Tab, view?: TableView) => void;
  onOpenTournament: (id: string) => void;
  onOpenFriend: (member: Member) => void;
}) {
  const [creating, setCreating] = useState(false);
  const [inboxOpen, setInboxOpen] = useState(false);
  useEffect(() => {
    if (inboxArrival) { setInboxOpen(true); onInboxConsumed?.(); }
  }, [inboxArrival, onInboxConsumed]);
  const load = useCallback(
    async (signal: AbortSignal) => {
      const [mine, publicTables] = await Promise.all(
        ["mine", "public"].map((view) =>
          api.request<{ tables: TableSummary[] }>(`/api/tables?view=${view}`, { signal }),
        ),
      );
      return { mine: mine.tables, publicTables: publicTables.tables };
    },
    [api],
  );
  const tables = useRemote(load);
  const quick = useQuickMatch(api, onOpen);
  const active = tables.data?.mine.filter(isActiveTable) ?? [];
  const resume = active.find((table) => table.status === "playing");
  const others = active.filter((table) => table !== resume);
  const ownSeat = resume?.players.you?.id === me.member.id ? "you" : "opp";
  const otherSeat = ownSeat === "you" ? "opp" : "you";
  const opponent = resume?.players[otherSeat];
  const live =
    tables.data?.publicTables.filter(
      (table) =>
        table.status === "playing" &&
        table.spectators &&
        table.players.you?.id !== me.member.id &&
        table.players.opp?.id !== me.member.id,
    ) ?? [];
  const friends = social?.friends ?? [];
  const around = friends.filter((friend) => friend.online).length;
  const events = social?.tournamentInvites ?? [];
  const inbox = social ? social.incoming.length + social.invites.length + events.length : 0;
  const profileButton = (
    <LodgeProfileButton person={memberPortrait(me.member)} status={me.settings.showOnline === false ? "hidden" : me.member.online ? "online" : "offline"} onOpen={() => onTab("you")} />
  );
  const emptyClass = "text-[16px] italic text-ivory/65";
  return (
    <>
      <LodgeLayout
        dailyApi={api}
        memberId={me.member.id}
        firstName={me.member.displayName.trim().split(/\s+/)[0]}
        profileButton={profileButton}
        inbox={inbox}
        onInbox={() => { onRetrySocial(); setInboxOpen(true); }}
        presenceLabel={
          social
            ? around
              ? `${around} ${around === 1 ? "friend" : "friends"} online`
              : "No friends online"
            : undefined
        }
        onQuickMatch={quick.startQuickMatch}
        quickBusy={quick.busy}
        quickDetail={quick.busy ? "Finding a seat…" : "Live player · 121 points"}
        onCreate={() => setCreating(true)}
      >
        <ErrorNotice
          message={quick.error}
          onRetry={quick.canRetry ? () => void quick.retry() : undefined}
        />
        <ErrorNotice message={tables.error} onRetry={tables.refresh} />
        <ErrorNotice message={socialError} onRetry={onRetrySocial} />
        {resume && (
          <ResumeCard
            name={resume.name}
            opponent={opponent ? memberPortrait(opponent) : undefined}
            target={resume.target}
            score={`${resume.scores[ownSeat]}–${resume.scores[otherSeat]}`}
            status="In play"
            onOpen={() => onOpen(resume.id)}
          />
        )}
        {others.length > 0 && (
          <>
            <SectionTitle
              icon={IconTables}
              action={<TextAction onClick={() => onTab("tables", "mine")}>All tables</TextAction>}
            >
              Your tables
            </SectionTitle>
            <RowList>
              {others.slice(0, 3).map((table) => (
                <TableRow
                  key={table.id}
                  table={table}
                  memberId={me.member.id}
                  onOpen={() => onOpen(table.id)}
                />
              ))}
            </RowList>
          </>
        )}
        <SectionTitle
          icon={IconFlame}
          action={<TextAction onClick={() => onTab("friends")}>All friends</TextAction>}
        >
          Friends
        </SectionTitle>
        {friends.length ? (
          <div className="fs-lodge-friends fs-scroll -mx-5 flex gap-4 overflow-x-auto px-5 pb-1">
            {friends.map((friend) => (
              <button
                key={friend.id}
                type="button"
                className="flex w-[64px] shrink-0 flex-col items-center gap-1.5"
                aria-label={`View ${friend.displayName}`}
                onClick={() => onOpenFriend(friend)}
              >
                <Avatar
                  person={memberPortrait(friend)}
                  size={58}
                />
                <span className="w-full truncate text-center text-[15px] font-semibold leading-none">
                  {friend.displayName}
                </span>
                <span className="fs-caps text-[8.5px] text-ivory/60">
                  {friend.online ? "Online" : "Offline"}
                </span>
              </button>
            ))}
          </div>
        ) : (
          <p className={emptyClass}>
            {social
              ? "Your friends will appear here when you add them."
              : socialError
                ? "Friend activity is unavailable."
                : "Checking who’s here…"}
          </p>
        )}
        <SectionTitle
          icon={IconLive}
          action={<TextAction onClick={() => onTab("tables", "live")}>Watch games</TextAction>}
        >
          Live tables
        </SectionTitle>
        {live.length ? (
          <RowList>
            {live.slice(0, 3).map((table) => (
              <TableRow
                key={table.id}
                table={table}
                memberId={me.member.id}
                onOpen={() => onOpen(table.id)}
              />
            ))}
          </RowList>
        ) : (
          <p className={emptyClass}>
            {tables.data
              ? "No tables are open to watch just now."
              : tables.error
                ? "Table activity is unavailable."
                : "Checking the tables…"}
          </p>
        )}
        {events.length > 0 && (
          <>
            <SectionTitle
              icon={IconTrophy}
              action={<TextAction onClick={() => onTab("tourneys")}>All events</TextAction>}
            >
              Tourney invites
            </SectionTitle>
            <RowList>
              {events.map((event) => (
                <button
                  key={event.id}
                  type="button"
                  onClick={() => onOpenTournament(event.id)}
                  className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3 text-left"
                >
                  <span className="text-[18px] font-semibold">
                    {event.name}
                    {event.scheduledStartAt && (
                      <small className="block font-normal">
                        <ScheduledTime at={event.scheduledStartAt} />
                      </small>
                    )}
                  </span>
                  <span className="text-[15px] text-ivory/65">
                    {event.entrants.length} of {event.size} seats
                  </span>
                </button>
              ))}
            </RowList>
          </>
        )}
        <AppDownloadTeaser />
      </LodgeLayout>
      {inboxOpen && <Sheet title="Inbox" icon={IconBell} onClose={() => setInboxOpen(false)}>
        <ErrorNotice message={socialError} onRetry={onRetrySocial} />
        {social ? <ConnectedInbox api={api} social={social} onRefresh={onRetrySocial}
          onOpenTable={onOpen} onOpenTournament={onOpenTournament} onOpenMember={onOpenFriend} />
          : !socialError && <p role="status">Checking your inbox…</p>}
      </Sheet>}
      {creating && (
        <CreateTable
          api={api}
          member={me.member}
          defaultSpectators={me.settings.allowWatch}
          onClose={() => setCreating(false)}
          onCreated={onOpen}
        />
      )}
    </>
  );
}
