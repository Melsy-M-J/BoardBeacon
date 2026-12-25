import React from 'react';
import { GameId } from '../types';
import { GameGuide } from '../data/gameGuides';
import { BookOpen, Trophy, Lightbulb, Play, X, Sparkles, CheckCircle2 } from 'lucide-react';

interface QuickStartGuideModalProps {
  guide: GameGuide;
  isFirstTime?: boolean;
  onClose: () => void;
}

const GameVisualBreakdown: React.FC<{ gameId: GameId }> = ({ gameId }) => {
  switch (gameId) {
    case 'tic-tac-toe':
      return (
        <div className="flex flex-col items-center gap-2">
          <div className="grid grid-cols-3 gap-1.5 w-32 h-32 p-2 rounded-xl bg-slate-900/90 border border-slate-700">
            {['X', 'O', '', 'O', 'X', '', '', '', 'X'].map((cell, i) => {
              const isWin = i === 0 || i === 4 || i === 8;
              return (
                <div
                  key={i}
                  className={`rounded-lg flex items-center justify-center font-black text-base border ${
                    isWin
                      ? 'bg-emerald-500/25 border-emerald-400 text-emerald-300 shadow-sm shadow-emerald-500/30'
                      : 'bg-slate-800/80 border-slate-700 text-rose-400'
                  }`}
                >
                  {cell}
                </div>
              );
            })}
          </div>
          <span className="text-[10px] font-mono text-emerald-300 font-bold">
            3 in a Row / Diagonal = WIN
          </span>
        </div>
      );

    case 'connect-four':
      return (
        <div className="flex flex-col items-center gap-2">
          <div className="grid grid-cols-5 gap-1.5 p-2.5 rounded-xl bg-blue-950/70 border border-blue-500/30">
            {[
              ['', '', '', '', ''],
              ['', '', '', 'Y', ''],
              ['', 'R', 'Y', 'R', ''],
              ['Y', 'Y', 'Y', 'Y', 'R'],
            ]
              .flat()
              .map((cell, i) => {
                const isWin = i >= 15 && i <= 18;
                return (
                  <div
                    key={i}
                    className={`w-6 h-6 rounded-full border flex items-center justify-center ${
                      cell === 'Y'
                        ? isWin
                          ? 'bg-amber-400 border-white ring-2 ring-emerald-400 shadow-md'
                          : 'bg-amber-400 border-amber-200'
                        : cell === 'R'
                        ? 'bg-rose-500 border-rose-300'
                        : 'bg-slate-950/90 border-slate-800'
                    }`}
                  />
                );
              })}
          </div>
          <span className="text-[10px] font-mono text-amber-300 font-bold">
            4 Connected Discs = WIN
          </span>
        </div>
      );

    case 'chess':
      return (
        <div className="flex flex-col items-center gap-2">
          <div className="grid grid-cols-4 grid-rows-4 w-32 h-32 rounded-xl overflow-hidden border border-slate-700">
            {[
              ' ', ' ', ' ', '♚',
              ' ', ' ', '♕', ' ',
              ' ', ' ', '♗', ' ',
              ' ', ' ', ' ', ' ',
            ].map((sym, i) => {
              const r = Math.floor(i / 4);
              const c = i % 4;
              const isLight = (r + c) % 2 === 0;
              const isKingDanger = i === 3;
              const isAttacker = i === 6 || i === 10;
              return (
                <div
                  key={i}
                  className={`flex items-center justify-center text-lg font-bold relative ${
                    isKingDanger
                      ? 'bg-rose-500/40 ring-2 ring-inset ring-rose-400'
                      : isAttacker
                      ? 'bg-emerald-500/25 ring-1 ring-inset ring-emerald-400/70'
                      : isLight
                      ? 'bg-slate-700/70'
                      : 'bg-slate-800/90'
                  }`}
                >
                  <span className={sym === '♚' ? 'text-rose-200' : 'text-white'}>{sym}</span>
                </div>
              );
            })}
          </div>
          <span className="text-[10px] font-mono text-emerald-300 font-bold">
            King Attack + No Escape = Checkmate (#)
          </span>
        </div>
      );

    case 'checkers':
      return (
        <div className="flex flex-col items-center gap-2">
          <div className="grid grid-cols-4 grid-rows-4 w-32 h-32 rounded-xl overflow-hidden border border-slate-700">
            {Array.from({ length: 16 }).map((_, i) => {
              const r = Math.floor(i / 4);
              const c = i % 4;
              const isDark = (r + c) % 2 === 1;
              const isKingTarget = i === 3;
              const isCaptured = i === 6;
              const isOrigin = i === 9;
              return (
                <div
                  key={i}
                  className={`flex items-center justify-center relative ${
                    isDark ? 'bg-slate-800' : 'bg-slate-700/50'
                  } ${isKingTarget ? 'ring-2 ring-inset ring-amber-400 bg-amber-500/20' : ''}`}
                >
                  {isKingTarget && (
                    <div className="w-5 h-5 rounded-full bg-rose-500 border-2 border-amber-300 flex items-center justify-center text-[10px]">
                      👑
                    </div>
                  )}
                  {isCaptured && (
                    <div className="w-5 h-5 rounded-full bg-slate-400/50 border border-dashed border-rose-400 opacity-60 flex items-center justify-center text-[9px] text-rose-300 font-bold">
                      ✕
                    </div>
                  )}
                  {isOrigin && (
                    <div className="w-5 h-5 rounded-full border-2 border-dashed border-emerald-400 flex items-center justify-center text-[9px] text-emerald-300 font-bold">
                      ↗
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <span className="text-[10px] font-mono text-amber-300 font-bold">
            Jump Enemy (✕) → Crown King (👑)
          </span>
        </div>
      );

    case 'memory-game':
      return (
        <div className="flex flex-col items-center gap-2">
          <div className="grid grid-cols-4 gap-1.5 p-2.5 rounded-xl bg-slate-900/90 border border-slate-700">
            {['💎', '?', '?', '💎', '?', '🔥', '🔥', '?'].map((card, i) => {
              const matched = card !== '?';
              return (
                <div
                  key={i}
                  className={`w-7 h-9 rounded-lg border flex items-center justify-center text-sm font-bold ${
                    matched
                      ? 'bg-emerald-500/20 border-emerald-400 text-white shadow-sm'
                      : 'bg-slate-800 border-slate-600 text-slate-500'
                  }`}
                >
                  {card}
                </div>
              );
            })}
          </div>
          <span className="text-[10px] font-mono text-emerald-300 font-bold">
            Match All Identical Pairs = WIN
          </span>
        </div>
      );

    case 'snake-and-ladder':
      return (
        <div className="flex flex-col items-center gap-2">
          <div className="grid grid-cols-4 gap-1.5 p-2 rounded-xl bg-slate-900/90 border border-slate-700 w-44">
            {[
              { n: 97, tag: '' },
              { n: 98, tag: '🐍↓', cls: 'bg-rose-500/20 border-rose-400/60 text-rose-300' },
              { n: 99, tag: '' },
              { n: 100, tag: '🏆', cls: 'bg-amber-500/25 border-amber-400 text-amber-300 font-black' },
              { n: 96, tag: '' },
              { n: 95, tag: '' },
              { n: 94, tag: '🪜↑', cls: 'bg-emerald-500/20 border-emerald-400/60 text-emerald-300' },
              { n: 93, tag: '' },
            ].map((cell) => (
              <div
                key={cell.n}
                className={`h-10 rounded-lg border flex flex-col items-center justify-center text-[10px] font-mono ${
                  cell.cls || 'bg-slate-800/80 border-slate-700 text-slate-300'
                }`}
              >
                <span>{cell.n}</span>
                {cell.tag && <span className="text-[10px] leading-none">{cell.tag}</span>}
              </div>
            ))}
          </div>
          <span className="text-[10px] font-mono text-amber-300 font-bold">
            Climb 🪜 · Dodge 🐍 · Reach 100
          </span>
        </div>
      );

    case 'sudoku':
      return (
        <div className="flex flex-col items-center gap-2">
          <div className="grid grid-cols-3 gap-1 p-2 rounded-xl bg-slate-900/90 border border-slate-700 w-32 h-32">
            {[5, 3, 7, 6, 1, 9, 8, 4, 2].map((num, i) => {
              const isTarget = i === 2;
              const isHighlighted = i < 3 || i % 3 === 2;
              return (
                <div
                  key={i}
                  className={`rounded-md flex items-center justify-center font-mono font-bold text-sm border ${
                    isTarget
                      ? 'bg-cyan-500/30 border-cyan-400 text-cyan-200 ring-1 ring-cyan-400'
                      : isHighlighted
                      ? 'bg-cyan-500/10 border-cyan-500/30 text-slate-200'
                      : 'bg-slate-800 border-slate-700 text-slate-400'
                  }`}
                >
                  {num}
                </div>
              );
            })}
          </div>
          <span className="text-[10px] font-mono text-cyan-300 font-bold">
            Unique 1–9 per Row, Col & Box
          </span>
        </div>
      );

    case 'ludo':
      return (
        <div className="flex flex-col items-center gap-2">
          <div className="flex items-center gap-1.5 p-2.5 rounded-xl bg-slate-900/90 border border-slate-700">
            <div className="px-2 py-1 rounded-lg bg-slate-800 border border-slate-700 text-[10px] font-mono text-slate-300">
              🎲 6
            </div>
            <span className="text-slate-500 text-xs">→</span>
            <div className="px-2 py-1 rounded-lg bg-cyan-500/15 border border-cyan-400/50 text-[10px] font-mono text-cyan-300">
              ★ Safe
            </div>
            <span className="text-slate-500 text-xs">→</span>
            <div className="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400 text-[10px] font-mono font-bold text-emerald-300">
              🏠 ×4
            </div>
          </div>
          <span className="text-[10px] font-mono text-emerald-300 font-bold">
            Roll 6 → Race Track → All 4 Home
          </span>
        </div>
      );

    case 'mahjong':
      return (
        <div className="flex flex-col items-center gap-2">
          <div className="flex items-center gap-1.5 p-2.5 rounded-xl bg-slate-900/90 border border-slate-700">
            <div className="w-8 h-10 rounded-lg bg-cyan-500/25 border-2 border-cyan-400 flex items-center justify-center text-base shadow-md">
              🀄
            </div>
            <div className="w-8 h-10 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center text-xs text-slate-500 opacity-50">
              🔒
            </div>
            <div className="w-8 h-10 rounded-lg bg-cyan-500/25 border-2 border-cyan-400 flex items-center justify-center text-base shadow-md">
              🀄
            </div>
          </div>
          <span className="text-[10px] font-mono text-cyan-300 font-bold">
            Match Free Open-Edge Pairs (🀄 = 🀄)
          </span>
        </div>
      );

    case 'catan':
      return (
        <div className="flex flex-col items-center gap-2">
          <div className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-900/90 border border-slate-700">
            <div className="px-2 py-1 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-[10px] font-mono text-emerald-300">
              🌲🧱🐑🌾⛰️
            </div>
            <span className="text-slate-500 text-xs">→</span>
            <div className="px-2 py-1 rounded-lg bg-cyan-500/20 border border-cyan-400/50 text-[10px] font-mono text-cyan-300">
              🏠 1 VP · 🏰 2 VP
            </div>
            <span className="text-slate-500 text-xs">→</span>
            <div className="px-2 py-1 rounded-lg bg-amber-500/20 border border-amber-400/60 text-[10px] font-mono font-bold text-amber-300">
              10 VP
            </div>
          </div>
          <span className="text-[10px] font-mono text-amber-300 font-bold">
            Harvest Hexes → Build Roads, Towns & Cities → 10 VP Wins
          </span>
        </div>
      );

    case 'chomp':
      return (
        <div className="flex flex-col items-center gap-2">
          <div className="grid grid-cols-4 gap-1 p-2.5 rounded-xl bg-slate-900/90 border border-slate-700">
            <div className="w-7 h-7 rounded-md bg-emerald-600/80 border border-emerald-300 flex items-center justify-center text-[10px] font-bold text-white">
              ☠
            </div>
            <div className="w-7 h-7 rounded-md bg-amber-800/90 border border-amber-500/40" />
            <div className="w-7 h-7 rounded-md bg-amber-800/90 border border-amber-500/40" />
            <div className="w-7 h-7 rounded-md bg-amber-800/90 border border-amber-500/40" />
            <div className="w-7 h-7 rounded-md bg-amber-800/90 border border-amber-500/40" />
            <div className="w-7 h-7 rounded-md bg-amber-800/90 border border-amber-500/40" />
            <div className="w-7 h-7 rounded-md border border-dashed border-amber-400/50 bg-amber-500/15" />
            <div className="w-7 h-7 rounded-md border border-dashed border-amber-400/50 bg-amber-500/15" />
            <div className="w-7 h-7 rounded-md bg-amber-800/90 border border-amber-500/40" />
            <div className="w-7 h-7 rounded-md bg-amber-800/90 border border-amber-500/40" />
            <div className="w-7 h-7 rounded-md border border-dashed border-amber-400/50 bg-amber-500/15" />
            <div className="w-7 h-7 rounded-md border border-dashed border-amber-400/50 bg-amber-500/15" />
          </div>
          <span className="text-[10px] font-mono text-amber-300 font-bold">
            Bite Rectangle → Avoid Poison Corner (☠)
          </span>
        </div>
      );

    default:
      return null;
  }
};

export const QuickStartGuideModal: React.FC<QuickStartGuideModalProps> = ({
  guide,
  isFirstTime = false,
  onClose,
}) => {
  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        style={{
          backgroundColor: 'var(--theme-surface-card, #0f172a)',
          borderColor: 'var(--theme-border-hairline, #1e293b)',
        }}
        className="border rounded-3xl p-5 sm:p-7 max-w-xl w-full shadow-2xl flex flex-col gap-5 animate-scale-in max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-cyan-500/15 border border-cyan-500/40 text-cyan-400 flex items-center justify-center flex-shrink-0 shadow-sm">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 flex items-center gap-1">
                  <Sparkles className="w-2.5 h-2.5" />
                  <span>{isFirstTime ? 'First Play · Quick Start Guide' : 'Quick Start Guide'}</span>
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-white mt-1">
                How to Play {guide.title}
              </h2>
              <p className="text-xs text-slate-400">{guide.subtitle}</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-400 hover:text-white border border-slate-700 transition-colors cursor-pointer"
            aria-label="Close guide"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Visual Breakdown: How to Win */}
        <div className="rounded-2xl bg-slate-950/75 border border-slate-800 p-4 flex flex-col sm:flex-row items-center gap-4">
          <div className="flex-shrink-0">
            <GameVisualBreakdown gameId={guide.gameId} />
          </div>

          <div className="flex-1 text-center sm:text-left">
            <div className="flex items-center justify-center sm:justify-start gap-1.5 text-amber-400 text-xs font-extrabold uppercase tracking-wider">
              <Trophy className="w-3.5 h-3.5" />
              <span>How to Win</span>
            </div>
            <p className="text-sm font-bold text-white mt-1 leading-snug">
              {guide.winGoal}
            </p>
            <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
              {guide.visualCaption}
            </p>
          </div>
        </div>

        {/* Core Rules */}
        <div className="flex flex-col gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            <span>Core Rules</span>
          </h3>
          <ul className="flex flex-col gap-2">
            {guide.rules.map((rule, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2.5 text-xs text-slate-300 bg-slate-950/50 border border-slate-800/80 rounded-xl px-3 py-2.5 leading-relaxed"
              >
                <span className="w-5 h-5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 font-mono font-bold text-[10px] flex items-center justify-center flex-shrink-0 mt-0.5">
                  {idx + 1}
                </span>
                <span>{rule}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Pro Tip */}
        <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-3.5 flex items-start gap-2.5">
          <Lightbulb className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
          <div className="text-xs text-slate-200 leading-relaxed">
            <strong className="text-amber-300">Winning Tip:</strong> {guide.proTip}
          </div>
        </div>

        {/* Action Button */}
        <button
          onClick={onClose}
          className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-400 hover:from-cyan-400 hover:to-emerald-300 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg shadow-cyan-500/25 transition-all active:scale-98 cursor-pointer"
        >
          <Play className="w-4 h-4 fill-current" />
          <span>Got It, Let’s Play!</span>
        </button>
      </div>
    </div>
  );
};

export default QuickStartGuideModal;
