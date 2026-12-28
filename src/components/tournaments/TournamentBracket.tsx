import React from 'react';
import { BracketMatch, BracketParticipant, TournamentBracketState } from '../../types';
import { getRoundLabel } from '../../services/tournamentService';
import { Crown, Play } from 'lucide-react';

interface TournamentBracketProps {
  bracket: TournamentBracketState;
  onPlayMatch: (match: BracketMatch) => void;
  disabled?: boolean;
}

const ParticipantRow: React.FC<{
  participant: BracketParticipant | null;
  isWinner: boolean;
  isLoser: boolean;
  placeholder: string;
}> = ({ participant, isWinner, isLoser, placeholder }) => {
  if (!participant) {
    return (
      <div className="flex items-center justify-between gap-2 px-3 py-2 text-xs text-[var(--theme-text-secondary)] opacity-60">
        <span className="truncate">{placeholder}</span>
      </div>
    );
  }

  return (
    <div
      className={`flex items-center justify-between gap-2 px-3 py-2 text-xs transition-colors ${
        isWinner
          ? 'bg-emerald-500/15 text-[var(--theme-text-primary)] font-semibold'
          : isLoser
          ? 'opacity-50 text-[var(--theme-text-secondary)] line-through'
          : participant.isUser
          ? 'bg-[var(--theme-accent-primary)]/10 text-[var(--theme-text-primary)] font-semibold'
          : 'text-[var(--theme-text-primary)]'
      }`}
    >
      <div className="flex items-center gap-2 min-w-0">
        <span className="font-mono text-[10px] text-[var(--theme-text-secondary)] w-3 shrink-0 tabular-nums">
          {participant.seed}
        </span>
        <span className="text-sm shrink-0 leading-none">{participant.avatar}</span>
        <span className="truncate">
          {participant.name}
          {participant.isUser ? ' (You)' : ''}
        </span>
      </div>
      {isWinner && <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
    </div>
  );
};

export const TournamentBracket: React.FC<TournamentBracketProps> = ({
  bracket,
  onPlayMatch,
  disabled = false,
}) => {
  const rounds = Array.from({ length: bracket.totalRounds }, (_, i) => i + 1);
  const finalMatch = bracket.matches.find((m) => m.round === bracket.totalRounds);
  const champion =
    finalMatch?.winnerId
      ? finalMatch.playerA?.id === finalMatch.winnerId
        ? finalMatch.playerA
        : finalMatch.playerB
      : null;

  return (
    <div className="w-full overflow-x-auto pb-2">
      <div className="min-w-[680px] flex items-stretch gap-6">
        {rounds.map((round) => {
          const roundMatches = bracket.matches
            .filter((m) => m.round === round)
            .sort((a, b) => a.slot - b.slot);
          const roundTitle = getRoundLabel(round, bracket.totalRounds);

          return (
            <div key={round} className="flex-1 flex flex-col gap-3 min-w-[200px]">
              <div className="flex items-center justify-between pb-2 border-b border-[var(--theme-border-hairline)]">
                <h4 className="text-xs font-semibold text-[var(--theme-text-primary)]">
                  {roundTitle}
                </h4>
                <span className="text-[11px] font-mono text-[var(--theme-text-secondary)] tabular-nums">
                  {roundMatches.length} {roundMatches.length === 1 ? 'match' : 'matches'}
                </span>
              </div>

              <div className="flex-1 flex flex-col justify-around gap-4 py-1">
                {roundMatches.map((match) => {
                  const isUserMatch = Boolean(
                    match.playerA?.isUser || match.playerB?.isUser
                  );
                  const isPlayable =
                    !disabled &&
                    match.status === 'ready' &&
                    isUserMatch &&
                    Boolean(match.playerA && match.playerB);

                  const winnerA = Boolean(match.winnerId && match.playerA?.id === match.winnerId);
                  const winnerB = Boolean(match.winnerId && match.playerB?.id === match.winnerId);
                  const loserA = Boolean(match.winnerId && match.playerA?.id !== match.winnerId);
                  const loserB = Boolean(match.winnerId && match.playerB?.id !== match.winnerId);

                  return (
                    <div
                      key={match.id}
                      style={{
                        backgroundColor: 'var(--theme-bg-canvas)',
                        borderColor: isPlayable
                          ? 'var(--theme-accent-primary)'
                          : 'var(--theme-border-hairline)',
                      }}
                      className={`rounded-xl border overflow-hidden transition-colors ${
                        isPlayable ? 'ring-1 ring-[var(--theme-accent-primary)]/40' : ''
                      }`}
                    >
                      <div className="divide-y divide-[var(--theme-border-hairline)]">
                        <ParticipantRow
                          participant={match.playerA}
                          isWinner={winnerA}
                          isLoser={loserA}
                          placeholder={round === 1 ? 'Open Seat' : 'Winner TBD'}
                        />
                        <ParticipantRow
                          participant={match.playerB}
                          isWinner={winnerB}
                          isLoser={loserB}
                          placeholder={round === 1 ? 'Open Seat' : 'Winner TBD'}
                        />
                      </div>

                      <div className="px-3 py-1.5 border-t border-[var(--theme-border-hairline)] flex items-center justify-between gap-2 text-[11px] text-[var(--theme-text-secondary)]">
                        <span className="truncate font-mono">
                          {match.scoreSummary || `${match.difficulty} tier`}
                        </span>
                        {isPlayable && (
                          <button
                            type="button"
                            onClick={() => onPlayMatch(match)}
                            style={{
                              backgroundColor: 'var(--theme-accent-primary)',
                              color: '#020617',
                            }}
                            className="px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 shrink-0 hover:opacity-90 transition-opacity cursor-pointer"
                          >
                            <Play className="w-3 h-3 fill-current" />
                            <span>Play</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}

        {/* Champion Column */}
        <div className="w-[175px] shrink-0 flex flex-col gap-3">
          <div className="flex items-center justify-between pb-2 border-b border-[var(--theme-border-hairline)]">
            <h4 className="text-xs font-semibold text-amber-400">Champion</h4>
            <Crown className="w-3.5 h-3.5 text-amber-400" />
          </div>
          <div className="flex-1 flex items-center">
            <div
              style={{
                backgroundColor: 'var(--theme-bg-canvas)',
                borderColor: champion ? 'rgba(251, 191, 36, 0.5)' : 'var(--theme-border-hairline)',
              }}
              className="w-full rounded-xl border p-4 text-center flex flex-col items-center gap-2"
            >
              {champion ? (
                <>
                  <span className="text-3xl leading-none">{champion.avatar}</span>
                  <div className="text-sm font-bold text-[var(--theme-text-primary)] truncate max-w-full">
                    {champion.name}
                    {champion.isUser ? ' (You)' : ''}
                  </div>
                  <span className="text-[11px] text-amber-400 font-medium">
                    Tournament Winner
                  </span>
                </>
              ) : (
                <>
                  <Crown className="w-7 h-7 text-[var(--theme-text-secondary)] opacity-35" />
                  <span className="text-xs text-[var(--theme-text-secondary)]">
                    Awaiting final result
                  </span>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default TournamentBracket;
