# Retention predictor benchmark

## Purpose

This is a deterministic, synthetic, chronological backtest of the experimental exponential-survival Memory retention predictor. It compares forecasts with two deliberately simple baselines without changing live Memory SRS, due dates, Scheduler priorities or production forecast behaviour.

## Evaluation protocol

- Each held-out retrieval is forecast immediately before its recorded outcome time.
- The predictor receives the full fixture, but its predictedAt boundary must exclude the held-out event and every future event. A paired prefix-only forecast is asserted equal for every row.
- The empirical baseline is rebuilt from the chronological prefix only. It uses past outcomes from the same subject and retrieval action, preferring a sufficiently populated elapsed-time bucket and otherwise falling back to the pooled context.
- Partial retrieval is represented as 0.5, confident retrieval as 1, and failed retrieval as 0. This is an explicit synthetic scoring convention, not a validated psychological measurement.
- Forecast metrics are calculated on the same rows where the exponential model is available. Coverage is reported separately so that abstentions on sparse histories are not hidden.

## Baselines and metrics

1. **Fixed-interval baseline:** a predeclared three-day exponential half-life, independent of learner/item evidence. It is intentionally simple and is not tuned on the benchmark.
2. **Empirical pooled baseline:** a Beta(1,1)-smoothed mean of earlier same-context retrieval outcomes, using the same elapsed-time bucket when at least three examples exist and otherwise the full prior context.
3. **Experimental model:** the current target-specific exponential-survival fit with its existing same-context pooled prior.

The report prints:
- Brier score (mean squared probability error; lower is better);
- mean absolute error (lower is better);
- absolute calibration-in-the-large gap between mean predicted and mean observed outcome (lower is better); and
- model coverage and paired sample count.

## Results

First CI run passed on 17 December 2026 (workflow run [#50128269608](https://github.com/AIGsniperYt/neuronet/actions/runs/50128269608)).

| Measure | Experimental model | Fixed 3-day half-life | Empirical pooled |
|---|---:|---:|---:|
| Brier score (lower) | 0.2372 | 0.2350 | **0.2075** |
| Mean absolute error (lower) | 0.4374 | 0.4284 | **0.4114** |
| Calibration-in-the-large gap (lower) | 0.0547 | 0.0577 | **0.0153** |

The fixture produced 72 rolling-origin forecasts. The model returned forecasts for 69 (95.8% coverage); all three approaches were scored on the same 69 paired rows. The benchmark's seven assertions passed, alongside the existing retention prediction, calibration-history and session-adapter suites.

**Interpretation:** on this synthetic fixture, the experimental model did not beat either simple baseline. The empirical baseline performed best on all three reported measures. This is a useful warning against assuming that a more sophisticated survival fit is automatically better. It is not evidence that the empirical baseline is better for real learners: the fixture is small, synthetic and deliberately structured, and the 1 / 0.5 / 0 outcome mapping is provisional.

## Scope and limitations

- The fixtures are synthetic and deterministic. They verify chronology, reproducibility, abstention and comparative calculation; they are not a representative sample of learners and cannot establish educational effectiveness.
- The exponential model assumes a constant hazard within the fitted context. The benchmark does not validate that assumption.
- Memory grades are learner-reported. The 1 / 0.5 / 0 mapping is provisional and should not be mistaken for objective recall probability.
- The fixed three-day half-life is a reference baseline, not a recommended review interval.
- The empirical baseline is intentionally simple and may be noisy when context-specific history is sparse.
- The paired metrics exclude cases where the model abstains; coverage must be considered alongside error metrics.
- Timing-mismatched observations are explicitly excluded from calibration checks. Subject-context mismatches must not enter the pooled baseline.
- No benchmark output changes the live Memory SRS, review intervals, due dates or Scheduler ordering.
