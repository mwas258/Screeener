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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1A1A1A]/85 backdrop-blur-md animate-in fade-in duration-200">
      <div className="bg-[#2C2C2E] border border-[#3F3F42] rounded-3xl max-w-xl w-full max-h-[90vh] overflow-y-auto shadow-2xl shadow-black/80 flex flex-col text-[#F5F7FA]">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-[#3F3F42] sticky top-0 bg-[#2C2C2E]/95 backdrop-blur-md z-10">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#FFC107]/10 border border-[#FFC107]/20 flex items-center justify-center text-[#FFC107]">
              <Cpu className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#F5F7FA]">Automated Verification Suite</h2>
              <p className="text-xs text-[#A4ADBC]">Crypto Arbitrage & Invariant Integrity Checks</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-[#363639] hover:bg-[#3F3F42] flex items-center justify-center text-[#A4ADBC] hover:text-[#F5F7FA] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex items-center justify-between bg-[#232325] p-4 rounded-2xl border border-[#3F3F42]">
            <div>
              <div className="text-xs font-semibold text-[#F5F7FA]">QA & Math Engine Tests</div>
              <div className="text-[11px] text-[#A4ADBC] mt-0.5">
                Verifies crypto spreads, exchange fee matrices, streaks & UTC daily rewards
              </div>
            </div>
            <button
              onClick={handleRunTests}
              disabled={running}
              className="px-4 py-2 bg-[#FFC107] hover:bg-[#E5AC00] active:scale-95 text-[#1A1A1A] font-bold text-xs rounded-xl flex items-center gap-1.5 transition-all shadow-md shadow-[#FFC107]/20"
            >
              {running ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5 fill-current" />}
              <span>{running ? 'Executing...' : 'Run All Tests'}</span>
            </button>
          </div>

          {testData && (
            <div className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-bold text-[#A4ADBC]">
                  Results: <span className="font-mono text-[#F5F7FA]">{testData.testsPassed} / {testData.totalTests}</span> Checks Passed
                </span>
                <span
                  className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                    testData.allPassed
                      ? 'bg-[#31C48D]/15 text-[#31C48D] border border-[#31C48D]/30'
                      : 'bg-[#F16C75]/15 text-[#F16C75] border border-[#F16C75]/30'
                  }`}
                >
                  {testData.allPassed ? 'ALL INVARIANTS SATISFIED' : 'FAILURES DETECTED'}
                </span>
              </div>

              <div className="space-y-2">
                {testData.results.map((t: any, idx: number) => (
                  <div
                    key={idx}
                    className="p-3 bg-[#232325] rounded-2xl border border-[#3F3F42] flex items-start gap-3"
                  >
                    {t.passed ? (
                      <CheckCircle2 className="w-4 h-4 text-[#31C48D] shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-4 h-4 text-[#F16C75] shrink-0 mt-0.5" />
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[#F5F7FA] truncate">{t.testName}</span>
                        <span className="text-[10px] text-[#A4ADBC] font-mono">{t.category}</span>
                      </div>
                      {t.details && (
                        <p className="text-[11px] text-[#A4ADBC] mt-0.5 leading-relaxed font-mono">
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
            <div className="text-center py-8 text-[#707B8D] text-xs">
              Click &quot;Run All Tests&quot; to execute the automated verification suite against the server.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
