# Personal goals and dashboard editing

Nutri Buddy separates a metric's role from its target amount. Any of energy,
protein, carbs, fat or fiber can be the main goal. A user can also choose **All
goals equally**. The existing energy and macro targets are preserved during the
settings upgrade; fiber starts as a tracker without an active goal.

| Role | Overview behavior | Streak behavior |
| --- | --- | --- |
| Main goal | Large summary with its own unit and target | Required with Main goal only; also required with Every goal |
| Side goal | Smaller target progress indicator | Required only with Every goal |
| Track only | Amount, without a goal or completion claim | Ignored |
| Hidden | Removed from the dashboard; target and meal records retained | Ignored |

Choosing **All goals equally** removes the single main goal and shows a combined
goal count with equally sized nutrient indicators. With no goals, the app shows
tracking amounts and awards no streak days.

**At least** is the default completion rule, as requested. Each goal can instead
use **At most**, or **In range** with a user-entered percentage around its target.
For example, 150 g with a 10% range accepts 135–165 g, inclusive. These are product
controls for targets chosen by the user, rather than personalized dietary advice.

The streak uses **Main goal only** by default. **Every goal** requires every active
goal and is also used when goals have equal importance. A day needs completed,
non-sample meal nutrition; empty days and drafts cannot earn it. Unknown or partial
fiber data cannot establish a fiber goal. Future dates are excluded. An unfinished
today leaves yesterday's current streak intact until the day passes. Meal edits,
deletions, goal edits and rule changes recalculate streaks from saved meals using
the current settings, including historical days; the editor explains this.

In **Profile → Edit dashboard**, users preview cards, remove or restore sections,
choose individual metric roles, and configure completion/streak rules. Changes
are drafts until **Save dashboard** succeeds. Cancel discards them. A failed save
leaves the editor and its draft available for retry. Hiding a section preserves
its goals; changing a metric to Hidden removes its goal eligibility. Target
amounts are edited in **Daily targets → Edit goals**.

## Research behind the model

- [MacroFactor: Set Custom Nutrient Goals](https://help.macrofactorapp.com/en/articles/136-set-custom-nutrient-goals)
  allows individual nutrient goals to be absent or custom and supports floor,
  target and ceiling parameters.
- [Cronometer: Nutrient Targets](https://support.cronometer.com/hc/en-us/articles/360060170532-Nutrient-Targets)
  exposes custom nutrient targets, optional maximum thresholds and visibility.
- [MyFitnessPal: View and customize nutrients](https://support.myfitnesspal.com/hc/en-us/articles/360032621991-How-to-view-and-customize-your-nutrients-in-MyFitnessPal)
  distinguishes nutrient display preferences from changing goal values.

These products support the distinction between a visible tracker and an active
goal. The main/side hierarchy and configurable streak scope are Nutri Buddy's
design choices to support protein-only users, several simultaneous goals, and
tracking without targets.

## Verification

`npm --prefix mobile-v2 run test:storage` covers completion boundaries, aggregated
daily totals, main/all streak rules, sample/draft exclusions, missing fiber,
calendar gaps, future dates, edits and settings migration/persistence.

With the Expo web preview running, `npm --prefix mobile-v2 run test:studio` covers
the editor, target changes, cancel, failed-save retry, reload, responsive metric
alignment, equal meal-menu spacing, and motion. Physical Android/iPhone motion
and touch behavior still need device validation.
