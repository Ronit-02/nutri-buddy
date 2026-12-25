import React, {useRef, useState} from 'react';
import {StyleSheet, Text, View} from 'react-native';
import {colors as c, fonts as f, metricColors} from '../theme';
import {formatAmount} from '../format';
import {metrics, metricLabels, metricUnit, streakDescription, type Metric, type GoalSettings, type NutrientMode} from '../goals';
// One sheet for goals and Home. Its first screen lists sections: Nutrition goals (every nutrient, hidden ones too, so there is no separate Add metric), Trackers and Home sections. Which days count as on target sits at the end of Nutrition goals.
import {useTracker} from '../context/TrackerContext';
import {MotionPressable as Pressable} from './Motion';
import {AppIcon} from './AppIcon';
import {Button} from './UI';
import {ReviewField} from './FoodReviewUI';
import {Chip, Segmented, Sheet, Toggle, d} from './DesignSystem';
import {defaultTrackers, extraTrackers, type ExtraTracker} from '../trackers';
type Panel = 'edit' | 'goals' | 'metric' | 'sections' | 'trackers';
type RoleKey = 'main' | 'side' | 'track' | 'hidden';
const roleOptions = [['main', 'Main'], ['side', 'Side'], ['track', 'Track'], ['hidden', 'Hide']] as const;
const roleLabels: Record<RoleKey, string> = {main: 'Main goal', side: 'Goal', track: 'Track only', hidden: 'Hidden'};
const roleHelp: Record<RoleKey, string> = {main: 'The large gauge on Home. There is always one main goal: to change it, pick another in the Main goal row.', side: 'A card with a progress bar toward the target.', track: 'Today’s amount on Home, without a target.', hidden: 'Not on Home. Your logged data is kept.'};
// The list: chips pick the one main goal; every other nutrient has Goal · Track · Hide on its row.
const sideOptions = [['side', 'Goal'], ['track', 'Track'], ['hidden', 'Hide']] as const;
const scopeOptions = [['primary', 'Main goal only'], ['all', 'Every goal']] as const;
const ruleOptions = [['atLeast', 'At least'], ['atMost', 'At most'], ['range', 'In range']] as const;
export function DashboardEditor({onClose, initialPanel: requested = 'edit', initialMetric = 'protein'}: {onClose: () => void; initialPanel?: Panel | 'targets'; initialMetric?: Metric}) {
 const tracker = useTracker(), initialPanel: Panel = requested === 'targets' ? 'edit' : requested;
 const [panel,setPanel] = useState<Panel>(initialPanel), [selected,setSelected] = useState<Metric>(initialMetric);
 const [modes,setModes] = useState({...tracker.preferences.nutrientModes}), [primaryGoal,setPrimary] = useState(tracker.preferences.primaryGoal), [scope,setScope] = useState(tracker.preferences.streakScope);
 const [display,setDisplay] = useState({...tracker.preferences.overview}), [waterFirst] = useState(tracker.preferences.waterFirst !== false);
 const [shown,setShown] = useState<ExtraTracker[]>(tracker.preferences.trackers ?? defaultTrackers);
 const trackerNames = [display.hydration && 'Water', ...extraTrackers.filter(key => shown.includes(key)).map(key => key === 'weight' ? 'Weight' : 'Sleep')].filter((name): name is string => Boolean(name)).map((name, index) => index ? name.toLowerCase() : name).join(', ');
 const [amounts,setAmounts] = useState(() => Object.fromEntries(metrics.map(key => [key,String(tracker.goals[key])])) as Record<Metric,string>);
 // Protein and carbs give about 4 kcal per gram and fat about 9: show what the macro targets add up to.
 const macroHint = () => { const [p,cb,ft,energy] = (['protein','carbs','fat','calories'] as const).map(key => Number(amounts[key]));
  if (![p,cb,ft,energy].every(value => Number.isFinite(value) && value >= 0) || !energy) return null;
  const total = Math.round((p * 4 + cb * 4 + ft * 9) / 10) * 10, gap = total - energy, off = Math.abs(gap) > energy * 0.1;
  return <View testID="macro-hint" style={s.hint}><Text style={d.small}><Text style={{color:c.ink,fontFamily:f.semibold}}>{'Protein, carbs and fat add up to about ' + formatAmount(total) + ' kcal.'}</Text>{off ? ' That is ' + formatAmount(Math.abs(gap)) + ' kcal ' + (gap > 0 ? 'more' : 'less') + ' than your ' + formatAmount(energy) + ' kcal energy target.' : ' Close to your ' + formatAmount(energy) + ' kcal energy target.'}</Text></View>; };
 const [rules,setRules] = useState(() => Object.fromEntries(metrics.map(key => [key,{...tracker.preferences.goalRules[key]}])) as GoalSettings['goalRules']);
 const [saving,setSaving] = useState(false), [error,setError] = useState(''), [discarding,setDiscarding] = useState(false); const started = useRef(false);
 const settings: GoalSettings = {nutrientModes:modes,primaryGoal,streakScope:scope,goalRules:rules};
 const draft = {amounts,modes,primaryGoal,scope,display,waterFirst,rules,shown}; const [original] = useState(() => JSON.stringify(draft));
 const dirty = JSON.stringify(draft) !== original;
 const close = () => {if(saving)return;if(dirty)setDiscarding(true);else onClose();};
 const roleKey = (key: Metric): RoleKey => modes[key] === 'track' ? 'track' : modes[key] === 'hidden' ? 'hidden' : primaryGoal === key ? 'main' : 'side';
 const targetText = (key: Metric) => { const n = Number(amounts[key]); return (amounts[key].trim() !== '' && Number.isFinite(n) ? formatAmount(n) : amounts[key]) + ' ' + metricUnit(key); };
 const ruleText = (key: Metric) => rules[key].kind === 'atLeast' ? 'At least ' + targetText(key) : rules[key].kind === 'atMost' ? 'No more than ' + targetText(key) : 'Within \u00b1' + formatAmount(rules[key].tolerance) + '% of ' + targetText(key);
 // Role straight from the list: Main moves the old main goal to side goals; the main goal itself only changes by picking another.
 const setRole = (key: Metric, role: RoleKey) => {if(role === 'main'){setModes(previous => ({...previous,[key]:'goal'}));setPrimary(key);return;}if(primaryGoal === key)return;setModes(previous => ({...previous,[key]:role === 'side' ? 'goal' : role}));};
 const nameCell = (key: Metric, big = false) => <Pressable accessibilityRole="button" accessibilityLabel={'Edit ' + metricLabels[key] + ' target'} disabled={saving} onPress={() => openMetric(key)} style={s.nameCell}>
  <View style={[s.dot, {backgroundColor: metricColors[key]}]} />
  <View style={{flex:1,gap:1}}><Text style={[d.label, big && {fontSize: 16}]} numberOfLines={1}>{metricLabels[key]}</Text><Text style={[d.small, roleKey(key) === 'hidden' && {color: c.muted}]} numberOfLines={1}>{modes[key] === 'goal' ? ruleText(key) : targetText(key)}</Text></View>
  {big && <AppIcon name="right" size={16} color={c.secondary}/>}
 </Pressable>;
 const roleList = () => <>
  <Text style={s.eyebrow}>Main goal</Text>
  <View testID="goal-main" style={s.chips}>{metrics.map(key => <Chip key={key} title={metricLabels[key]} selected={primaryGoal === key} label={'Main goal: ' + metricLabels[key]} disabled={saving} onPress={() => setRole(key, 'main')} />)}</View>
  {primaryGoal && <View style={[s.metricRow, s.mainRow, {marginTop: 10}]}>{nameCell(primaryGoal, true)}</View>}
  <Text style={s.eyebrow}>Other nutrients</Text>
  {metrics.filter(key => key !== primaryGoal).map(key => <View key={key} testID={'goal-row-' + key} style={s.metricRow}>{nameCell(key)}<View style={{width: 176}}><Segmented role="button" options={sideOptions} value={roleKey(key) as 'side' | 'track' | 'hidden'} label={title => metricLabels[key] + ': ' + title} onChange={role => setRole(key, role)} /></View></View>)}
 </>;
 const openMetric = (key: Metric) => {setSelected(key);setPanel('metric');setError('');};
 // There is always one main goal. Choosing Main on another nutrient moves the old main goal to side goals (choosing another role straight after gives it back); otherwise the main goal cannot be made a side goal, tracked or hidden.
 const setMode = (mode: NutrientMode, main = false) => {if(primaryGoal === selected && !main){if(!swapped)return;setPrimary(swapped);}setModes(previous => ({...previous,[selected]:mode}));if(main)setPrimary(selected);};
 const savedMain = tracker.preferences.primaryGoal, swapped = savedMain && primaryGoal === selected && savedMain !== selected && modes[savedMain] === 'goal' ? savedMain : null;
 const save = async () => {
  if(started.current)return;
  const goals = Object.fromEntries(metrics.map(key => [key,Number(amounts[key])])) as typeof tracker.goals;
  if(metrics.some(key => !Number.isFinite(goals[key]) || goals[key] <= 0 || goals[key] > ({calories:10000,protein:1000,carbs:2000,fat:1000,fiber:500}[key]))) {setError('Enter a positive target within the supported range.');return;}
  if(metrics.some(key => !Number.isFinite(rules[key].tolerance) || rules[key].tolerance < 0 || rules[key].tolerance > 100)){setError('Enter a range from 0 to 100 percent.');return;}
  started.current=true;setSaving(true);setError('');
  try {await tracker.setConfiguration(goals,{...tracker.preferences,...settings,overview:display,waterFirst,trackers:shown,welcomeDismissed: tracker.preferences.welcomeDismissed || requested === 'targets' || initialPanel === 'metric'});tracker.notify('Goals and home saved.');onClose();}
  catch {setError('Your changes could not be saved. They are still here. Try again.');}
  finally {started.current=false;setSaving(false);}
 };
 const title = discarding ? 'Discard changes?' : panel === 'edit' ? 'Goals & Home' : panel === 'goals' ? 'Nutrition goals' : panel === 'metric' ? metricLabels[selected] : panel === 'trackers' ? 'Trackers' : 'Home sections';
 // A nutrient opened from Nutrition goals goes back there; every other section goes back to the first screen.
 const back = panel === initialPanel ? undefined : () => {setPanel(panel === 'metric' && initialPanel === 'edit' ? 'goals' : 'edit');setError('');};
 const otherGoals = metrics.filter(key => modes[key] === 'goal' && key !== primaryGoal).length, tracked = metrics.filter(key => modes[key] === 'track').length;
 const goalsSummary = (primaryGoal ? metricLabels[primaryGoal] + ' main goal' : 'No main goal') + (otherGoals ? ', ' + otherGoals + (otherGoals === 1 ? ' more goal' : ' more goals') : '') + (tracked ? ', ' + tracked + ' tracked' : '');
 return <Sheet title={title} onClose={discarding ? () => setDiscarding(false) : close} onBack={!discarding ? back : undefined} busy={saving} subtitle={discarding ? 'Your saved settings will stay as they are.' : undefined} footer={!discarding ? <View style={{gap:8}}>{Boolean(error) && <Text accessibilityRole="alert" style={[d.body,{color:c.danger}]}>{error}</Text>}<Button title={saving ? 'Saving…' : 'Save changes'} disabled={saving} onPress={() => {void save();}}/></View> : undefined}>
  {discarding ? <View style={{gap:12}}><Button title="Keep editing" onPress={() => setDiscarding(false)}/><Button title="Discard changes" secondary onPress={onClose}/></View> : <View testID="dashboard-editor">
   {panel === 'goals' && <>{roleList()}{macroHint()}
    {/* Which days count as on target: the green checks on Home's week and "On target" in Progress. */}
    <Text style={s.eyebrow}>On-target days</Text>
    <Segmented role="button" options={scopeOptions} value={scope} label={title => 'On target: ' + title} onChange={setScope} />
    <Text style={[d.small,{marginTop:8}]}>{streakDescription(settings) + ' It shows as a green check on Home and in Progress.'}</Text>
   </>}
   {panel === 'edit' && <>
    <Pressable accessibilityRole="button" accessibilityLabel="Nutrition goals" onPress={() => setPanel('goals')} style={s.row}><View style={{flex:1,gap:4}}><Text style={d.label}>Nutrition goals</Text><Text style={d.small}>{goalsSummary}</Text></View><AppIcon name="right" size={16} color={c.secondary}/></Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel="Trackers" onPress={() => setPanel('trackers')} style={s.row}><View style={{flex:1,gap:4}}><Text style={d.label}>Trackers</Text><Text style={d.small}>{trackerNames || 'None on Home'}</Text></View><AppIcon name="right" size={16} color={c.secondary}/></Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel="Home sections" onPress={() => setPanel('sections')} style={s.row}><View style={{flex:1,gap:4}}><Text style={d.label}>Home sections</Text><Text style={d.small}>Week strip and sections</Text></View><AppIcon name="right" size={16} color={c.secondary}/></Pressable>
   </>}
   {panel === 'metric' && <View style={{gap:14}}>
    <ReviewField disabled={saving} label="Daily target" accessibilityLabel={selected + ' goal'} value={amounts[selected]} onChange={value => setAmounts(previous => ({...previous,[selected]:value}))} numeric unit={metricUnit(selected)}/>
    <Text style={[d.label, {marginTop: 6}]}>On Home</Text>
    <Segmented role="button" options={roleOptions} value={roleKey(selected)} label={title => metricLabels[selected] + ': ' + roleLabels[roleOptions.find(([, t]) => t === title)![0]]} disabled={roleKey(selected) === 'main' && !swapped ? ['side', 'track', 'hidden'] : []} onChange={key => key === 'main' ? setMode('goal', true) : key === 'side' ? setMode('goal') : setMode(key === 'track' ? 'track' : 'hidden')} />
    <Text style={d.small}>{swapped ? 'The large gauge on Home. ' + metricLabels[swapped] + ' becomes a side goal.' : roleHelp[roleKey(selected)]}</Text>
    {modes[selected] === 'goal' && <>
     <Text style={[d.label, {marginTop: 6}]}>Met when</Text>
     <Segmented role="button" options={ruleOptions} value={rules[selected].kind} label={title => metricLabels[selected] + ' rule: ' + title} onChange={kind => setRules(previous => ({...previous,[selected]:{...previous[selected],kind}}))} />
     <Text style={d.small}>{ruleText(selected)} a day.</Text>
     {rules[selected].kind === 'range' && <ReviewField disabled={saving} label="Range around target" accessibilityLabel={metricLabels[selected] + ' range percent'} value={String(rules[selected].tolerance)} onChange={value => setRules(previous => ({...previous,[selected]:{...previous[selected],tolerance:value.trim() ? Number(value) : 0}}))} numeric unit="%"/>}
    </>}
    {selected !== 'fiber' && macroHint()}
   </View>}
   {panel === 'trackers' && <>{([['water','Water','Glasses toward 2 L a day'],['weight','Weight','Your weight against a goal'],['sleep','Sleep','Hours slept against a goal']] as const).map(([key,label,note]) => <View key={key} style={s.row}><View style={{flex:1,gap:4}}><Text style={d.label}>{label}</Text><Text style={d.small}>{note}</Text></View><Toggle label={'Show ' + label.toLowerCase()} value={key === 'water' ? display.hydration : shown.includes(key)} onChange={value => key === 'water' ? setDisplay(previous => ({...previous,hydration:value})) : setShown(previous => extraTrackers.filter(id => id === key ? value : previous.includes(id)))}/></View>)}<Text style={[d.small,{marginTop:16}]}>Trackers sit below your nutrients on Home. Turning one off keeps what you logged.</Text></>}
   {panel === 'sections' && <>{([['week','Week & logging streak'],['energy','Main summary'],['nutrients','Nutrients']] as const).map(([key,label]) => <View key={key} style={s.row}><Text style={d.body}>{label}</Text><Toggle label={'Show ' + label.toLowerCase()} value={display[key]} onChange={value => setDisplay(previous => ({...previous,[key]:value}))}/></View>)}<Text style={[d.small,{marginTop:16}]}>Nutrients sit in three columns, with Trackers below them. Hiding a section keeps your data.</Text></>}
  </View>}
 </Sheet>;
}
const s = StyleSheet.create({eyebrow:{fontFamily:f.semibold,fontSize:12,lineHeight:16,letterSpacing:0.8,textTransform:'uppercase',color:c.secondary,marginTop:18,marginBottom:6},metricRow:{minHeight:52,paddingVertical:10,flexDirection:'row',alignItems:'center',gap:10,borderBottomWidth:1,borderColor:c.line},mainRow:{minHeight:60,paddingHorizontal:14,borderRadius:14,borderBottomWidth:0,backgroundColor:c.subtle,borderWidth:1,borderColor:c.cardEdge},dot:{width:8,height:8,borderRadius:4},nameCell:{flex:1,minHeight:44,flexDirection:'row',alignItems:'center',gap:10},chips:{flexDirection:'row',flexWrap:'wrap',gap:8},row:{minHeight:64,paddingVertical:12,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:12,borderBottomWidth:1,borderColor:c.line},hint:{marginTop:16,padding:14,borderRadius:12,borderWidth:1,borderColor:c.cardEdge,backgroundColor:c.subtle}});
