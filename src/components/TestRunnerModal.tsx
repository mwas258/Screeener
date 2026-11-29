import React, { useState } from 'react';
import {
  X,
  Play,
  CheckCircle2,
  XCircle,
  Loader2,
  Cpu,
} from 'lucide-react';

interface TestRunnerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const TestRunnerModal: React.FC<TestRunnerModalProps> = ({ isOpen, onClose }) => {
  const [running, setRunning] = useState(false);
  const [testData, setTestData] = useState<any>(null);

  if (!isOpen) return null;

  const handleRunTests = async () => {
    setRunning(true);
    try {
      const res = await fetch('/api/tests/run');
      const data = await res.json();
      setTestData(data);
    } catch (err: any) {
      setTestData({
        testsPassed: 0,
        totalTests: 0,
        allPassed: false,
        results: [{ category: 'System', testName: 'API Test Runner', passed: false, details: err.message }],
      });
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[color:var(--color-main-bg)]/85 backdrop-blur-md animate-in fade-in duration-200">
      <div className="bg-[color:var(--color-card-surface)] border border-[color:var(--color-border)] rounded-3xl max-w-xl w-full max-h-[90vh] overflow-y-auto shadow-2xl shadow-[color:var(--color-shadow-strong)] flex flex-col text-[color:var(--color-primary-text)]">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-[color:var(--color-border)] sticky top-0 bg-[color:var(--color-card-surface)]/95 backdrop-blur-md z-10">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[color:var(--color-gold)]/10 border border-[color:var(--color-gold)]/20 flex items-center justify-center text-[color:var(--color-gold-text)]">
              <Cpu className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[color:var(--color-primary-text)]">Automated Verification Suite</h2>
              <p className="text-xs text-[color:var(--color-secondary-text)]">Crypto Arbitrage & Invariant Integrity Checks</p>
            </div>
          </div>
          <button aria-label="Close"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-[color:var(--color-elevated-surface)] hover:bg-[color:var(--color-border)] flex items-center justify-center text-[color:var(--color-secondary-text)] hover:text-[color:var(--color-primary-text)] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex items-center justify-between bg-[color:var(--color-secondary-bg)] p-4 rounded-2xl border border-[color:var(--color-border)]">
            <div>
              <div className="text-xs font-semibold text-[color:var(--color-primary-text)]">QA & Math Engine Tests</div>
              <div className="text-[11px] text-[color:var(--color-secondary-text)] mt-0.5">
                Verifies crypto spreads, exchange fee matrices, streaks & UTC daily rewards
              </div>
            </div>
            <button
              onClick={handleRunTests}
              disabled={running}
              className="px-4 py-2 bg-[color:var(--color-gold)] hover:bg-[color:var(--color-pressed-gold)] active:scale-95 text-[color:var(--color-on-gold)] font-bold text-xs rounded-xl flex items-center gap-1.5 transition-all shadow-md shadow-[color:var(--color-gold)]/20"
            >
              {running ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5 fill-current" />}
              <span>{running ? 'Executing...' : 'Run All Tests'}</span>
            </button>
          </div>

          {testData && (
            <div className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-bold text-[color:var(--color-secondary-text)]">
                  Results: <span className="font-mono text-[color:var(--color-primary-text)]">{testData.testsPassed} / {testData.totalTests}</span> Checks Passed
                </span>
                <span
                  className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                    testData.allPassed
                      ? 'bg-[color:var(--color-positive)]/15 text-[color:var(--color-positive-text)] border border-[color:var(--color-positive)]/30'
                      : 'bg-[color:var(--color-negative)]/15 text-[color:var(--color-negative-text)] border border-[color:var(--color-negative)]/30'
                  }`}
                >
                  {testData.allPassed ? 'ALL INVARIANTS SATISFIED' : 'FAILURES DETECTED'}
                </span>
              </div>

              <div className="space-y-2">
                {testData.results.map((t: any, idx: number) => (
                  <div
                    key={idx}
                    className="p-3 bg-[color:var(--color-secondary-bg)] rounded-2xl border border-[color:var(--color-border)] flex items-start gap-3"
                  >
                    {t.passed ? (
                      <CheckCircle2 className="w-4 h-4 text-[color:var(--color-positive-text)] shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-4 h-4 text-[color:var(--color-negative-text)] shrink-0 mt-0.5" />
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[color:var(--color-primary-text)] truncate">{t.testName}</span>
                        <span className="text-[10px] text-[color:var(--color-secondary-text)] font-mono">{t.category}</span>
                      </div>
                      {t.details && (
                        <p className="text-[11px] text-[color:var(--color-secondary-text)] mt-0.5 leading-relaxed font-mono">
                          {t.details}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {!testData && !running && (
            <div className="text-center py-8 text-[color:var(--color-disabled-text)] text-xs">
              Click &quot;Run All Tests&quot; to execute the automated verification suite against the server.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
