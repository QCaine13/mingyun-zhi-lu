import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { cpuUsage } from 'node:process';
import { test } from 'node:test';
import { runEconomyBalanceSuite, runEconomySimulation, type EconomyArchetype, type EconomySimReport } from '../src/play/economySim.ts';
import { MARKET_TUNING } from '../src/play/market.ts';
import { borrowBank, MONTHLY_TUNING, repayBankLoan, settleMonthlyTick } from '../src/play/monthly.ts';
import { createInitialPlayState, depositBank, withdrawBank } from '../src/play/playerState.ts';

const archetypes: readonly EconomyArchetype[] = ['starter-trader', 'leveraged-investor', 'exploit-prober', 'convoy-sea-shock'];
const horizons = [100, 365] as const;
const seeds = [1, 42];

function reportFor(reports: readonly EconomySimReport[], archetype: EconomyArchetype, days: number, seed: number): EconomySimReport {
  const report = reports.find((item) => item.archetype === archetype && item.daysSimulated === days && item.seed === seed);
  assert.ok(report, `${archetype} at day ${days} with seed ${seed}`);
  return report;
}

const startedAt = performance.now();
const cpuStart = cpuUsage();
const baseline = runEconomyBalanceSuite();
const cpu = cpuUsage(cpuStart);
const cpuMilliseconds = (cpu.user + cpu.system) / 1000;
const suiteMilliseconds = performance.now() - startedAt;

test('the two-seed suite covers all four archetypes at both horizons within a 500 ms execution budget', (context) => {
  assert.equal(baseline.length, 16);
  for (const seed of seeds) {
    for (const archetype of archetypes) {
      for (const days of horizons) assert.ok(reportFor(baseline, archetype, days, seed));
    }
  }
  // Other test files compete for CPU time during the parallel repository test run.
  assert.ok(cpuMilliseconds < 500, `16 reports used ${cpuMilliseconds.toFixed(1)} ms of process CPU`);
  context.diagnostic(`16 reports: ${cpuMilliseconds.toFixed(1)} ms CPU, ${suiteMilliseconds.toFixed(1)} ms wall time`);
  assert.deepEqual(runEconomyBalanceSuite([]), []);
});

test('100- and 365-day outcomes reproduce every metric with the same seed and change with different seeds', () => {
  assert.deepEqual(runEconomyBalanceSuite([1, 42]), baseline);
  for (const archetype of archetypes) {
    for (const days of horizons) {
      assert.deepEqual(runEconomySimulation(archetype, { seed: 42, days }), reportFor(baseline, archetype, days, 42));
      assert.notDeepEqual(reportFor(baseline, archetype, days, 1).diagnostics,
        reportFor(baseline, archetype, days, 42).diagnostics);
    }
  }
  for (const report of baseline) {
    assert.deepEqual(report.warnings, [], `${report.archetype}/${report.seed}/${report.daysSimulated}`);
    assert.ok(report.peakGold >= Math.max(report.startingGold, report.endingGold));
    for (const amount of [report.startingGold, report.endingGold, report.netWorth, report.peakGold]) {
      assert.ok(Number.isSafeInteger(amount));
    }
    assert.ok(report.minPriceIndex >= MARKET_TUNING.MIN_INDEX);
    assert.ok(report.maxPriceIndex <= MARKET_TUNING.MAX_INDEX);
    assert.ok(report.minPriceIndex <= report.maxPriceIndex);
  }
});

test('every same-port round trip loses, repeated supply shocks expire, and bulk trades saturate at both index bounds', () => {
  for (const seed of seeds) {
    for (const days of horizons) {
      const report = reportFor(baseline, 'exploit-prober', days, seed);
      const { diagnostics } = report;
      assert.ok(diagnostics.completedVoyages > 0 && diagnostics.shippedUnits > 0, 'the prober actually sold cargo across its single corridor');
      assert.ok(diagnostics.samePortRoundTrips > 20);
      assert.equal(diagnostics.nonLossRoundTrips, 0);
      assert.ok(diagnostics.samePortNetGold < 0);
      assert.ok(report.endingGold < report.startingGold);
      assert.ok(diagnostics.bulkSaleProbes >= 10);
      assert.equal(diagnostics.lowestDumpIndex, 40);
      assert.equal(diagnostics.highestBuyIndex, 200);
      assert.ok(diagnostics.repeatedShocks > 0 && diagnostics.expiredShockMarkets > 0);
      assert.ok(Math.abs(diagnostics.peakEventMultiplier - MARKET_TUNING.MAX_EVENT_MULTIPLIER) < 1e-9);
      assert.equal(report.endingRank, 1);
      assert.equal(report.endingFleetSize, 1);
      assert.equal(report.bankrupt, true);
      assert.ok(report.arrearsMonths > 0 && diagnostics.endingArrears > 0);
    }
  }
});

test('trade and investment start with a single ship, reach four by day 100, and clear the eight-ship gates in year one', () => {
  for (const archetype of ['starter-trader', 'leveraged-investor'] as const) {
    const first = runEconomySimulation(archetype, { seed: 42, days: 1 });
    assert.equal(first.endingFleetSize, 1);
    assert.equal(first.endingRank, 1);
    for (const seed of seeds) {
      const early = reportFor(baseline, archetype, 100, seed);
      const late = reportFor(baseline, archetype, 365, seed);
      assert.equal(early.endingFleetSize, 4);
      assert.ok(early.dayReached4Ships !== null && early.dayReached4Ships >= 30 && early.dayReached4Ships <= 100);
      assert.equal(early.dayReached8Ships, null);
      assert.equal(late.dayReached4Ships, early.dayReached4Ships);
      assert.equal(late.endingRank, 8);
      assert.equal(late.endingFleetSize, 8);
      assert.ok(late.dayReached8Ships !== null && late.dayReached8Ships >= 180 && late.dayReached8Ships <= 365);
      assert.ok(late.diagnostics.investedGold >= 100_000);
      assert.equal(late.diagnostics.portsVisited, 10);
      assert.ok(late.diagnostics.upkeepPaid > early.diagnostics.upkeepPaid);
      assert.ok(late.diagnostics.convoyNetGold > 0);
      assert.equal(late.bankrupt, false);
      assert.equal(late.arrearsMonths, 0);
      if (archetype === 'leveraged-investor') {
        const finance = late.diagnostics;
        assert.ok(finance.borrowedGold > 0 && finance.loanInterestGold > 0 && finance.depositedGold > 0);
        assert.equal(finance.endingLoanGold, 0);
        assert.equal(finance.repaidGold, finance.borrowedGold + finance.loanInterestGold);
        assert.ok(finance.industrialRefits > 0);
      }
    }
  }
});

test('the ecosystem replays real hail and disruption logic while surviving storm damage and drawing on medical and coastal supplies', () => {
  for (const seed of seeds) {
    for (const days of horizons) {
      const report = reportFor(baseline, 'convoy-sea-shock', days, seed);
      const { diagnostics } = report;
      assert.ok(diagnostics.hailedFleets > 0 && diagnostics.securedLanes > 0);
      assert.ok(diagnostics.expiredShockMarkets > 0);
      assert.ok(diagnostics.storms > 0 && diagnostics.medicalDays > 0 && diagnostics.forages > 0);
      assert.ok(diagnostics.minimumHull > 0 && diagnostics.minimumHull < 100);
      assert.ok(diagnostics.minimumCrewHealth > 0 && diagnostics.minimumCrewHealth <= 100);
      assert.ok(diagnostics.peakEventMultiplier <= MARKET_TUNING.MAX_EVENT_MULTIPLIER + 1e-9);
      assert.equal(report.bankrupt, false);
    }
  }
  const voyager = reportFor(baseline, 'convoy-sea-shock', 365, 42);
  const captain = runEconomySimulation('convoy-sea-shock', { seed: 42, days: 365, difficulty: 'captain' });
  assert.ok(captain.diagnostics.minimumHull < voyager.diagnostics.minimumHull);
  assert.deepEqual(captain.warnings, []);
});

test('a year of missed upkeep and compounding debt remains finite, and a cash injection through withdrawals can clear both', () => {
  const initial = createInitialPlayState(42);
  const loan = borrowBank(initial, 'lisbon', 300, 1);
  assert.ok(loan.ok);
  assert.equal(depositBank(loan.state, loan.state.gold, 1).ok, true);
  const annual = settleMonthlyTick(loan.state, 365);
  assert.equal(annual.settlements.length, 12);
  let debt = 300;
  let deposit = 1800;
  let arrears = 0;
  for (const settlement of annual.settlements) {
    const interest = Math.ceil(debt * MONTHLY_TUNING.loanInterestPercent / 100);
    const yieldGold = Math.floor(deposit * MONTHLY_TUNING.depositInterestPercent / 100);
    assert.equal(settlement.loanInterest, interest);
    assert.equal(settlement.depositInterest, yieldGold);
    debt += interest;
    deposit += yieldGold;
    arrears += settlement.crewWages + settlement.officerWages + settlement.maintenance;
    assert.equal(settlement.paidGold, 0);
    assert.equal(settlement.arrears, arrears);
  }
  assert.equal(annual.state.gold, 0);
  assert.equal(annual.state.loanGold, debt);
  assert.equal(annual.state.bankGold, deposit);
  assert.equal(annual.state.upkeepArrears, arrears);
  for (const amount of [debt, deposit, arrears]) assert.ok(Number.isSafeInteger(amount) && amount > 0);
  assert.equal(withdrawBank(annual.state, annual.state.bankGold, 365).ok, true);
  const paid = repayBankLoan(annual.state, annual.state.loanGold, 365);
  assert.ok(paid.ok);
  const recovered = settleMonthlyTick(paid.state, 390);
  assert.equal(recovered.state.loanGold, 0);
  assert.equal(recovered.state.upkeepArrears, 0);
  assert.ok(recovered.state.gold > 0);
});

test('invalid simulation horizons are rejected and the default report uses a full year', () => {
  for (const days of [0, -1, 365.5, 366, Infinity, NaN]) {
    assert.throws(() => runEconomySimulation('starter-trader', { days }), /days must be 1–365/);
  }
  assert.deepEqual(runEconomySimulation('starter-trader'), reportFor(baseline, 'starter-trader', 365, 42));
});
