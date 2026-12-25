import React, {useRef, useState} from 'react';
import {ScrollView, StyleSheet, Text, View} from 'react-native';
import {MotionPressable as Pressable} from './Motion';
import {dateObject, localDate} from '../dates';
import {colors as c, fonts as f} from '../theme';
import {CalendarPicker} from './CalendarPicker';
import {useDialogs} from './DialogHost';
import {ReviewButton} from './FoodReviewUI';
import {AppIcon} from './AppIcon';
import {d} from './DesignSystem';
import {formatClock} from '../format';

export function TimePicker({value, onSave}: {value: string; onSave: (time: string) => void}) {
 const [hour, setHour] = useState(Number(value.slice(0,2))), [minute, setMinute] = useState(Number(value.slice(3)));
 const scrolled = useRef(new Set<string>());
 return <View style={{gap: 20}}><Text style={d.small}>24-hour time</Text><View style={{flexDirection: 'row', gap: 20}}>{[{label: 'Hour', count: 24, value: hour, set: setHour}, {label: 'Minute', count: 60, value: minute, set: setMinute}].map(part => <View key={part.label} style={{flex: 1, gap: 8}}><Text style={d.label}>{part.label}</Text><ScrollView ref={view => { if (view && !scrolled.current.has(part.label)) { scrolled.current.add(part.label); setTimeout(() => view.scrollTo({y: Math.max(0, part.value - 2) * 44, animated: false}), 0); } }} style={{height: 220}} showsVerticalScrollIndicator>{Array.from({length: part.count}, (_, n) => <Pressable key={n} accessibilityRole="button" accessibilityLabel={part.label + ' ' + n} accessibilityState={{selected: part.value === n}} onPress={() => part.set(n)} style={{minHeight: 44, justifyContent: 'center', alignItems: 'center', borderRadius: 10, backgroundColor: part.value === n ? c.accentSoft : c.paper}}><Text style={d.label}>{String(n).padStart(2,'0')}</Text></Pressable>)}</ScrollView></View>)}</View><ReviewButton title="Set time" onPress={() => onSave(String(hour).padStart(2,'0') + ':' + String(minute).padStart(2,'0'))}/></View>;
}
const t = StyleSheet.create({
 field: {flex: 1, minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, borderWidth: 1, borderColor: c.line, borderRadius: 14, backgroundColor: c.paper},
 caption: {fontFamily: f.regular, fontSize: 11, lineHeight: 14, color: c.secondary}, value: {fontFamily: f.medium, fontSize: 15, lineHeight: 20, color: c.ink},
});
export function MealDateTime({date, time, onDate, onTime}: {date: string; time: string; onDate: (date: string) => void; onTime: (time: string) => void}) {
 const {showDialog, closeDialog} = useDialogs();
 return <View style={{flexDirection: 'row', gap: 12}}>
  <Pressable accessibilityRole="button" accessibilityLabel="Choose meal date" onPress={() => showDialog({title: 'Meal date', content: <CalendarPicker selected={date} onSelect={next => {onDate(next); closeDialog();}}/>})} style={t.field}><AppIcon name="calendar" size={18}/><View><Text style={t.caption}>Date</Text><Text style={t.value}>{date === localDate() ? 'Today' : dateObject(date).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})}</Text></View></Pressable>
  <Pressable accessibilityRole="button" accessibilityLabel="Choose meal time" onPress={() => showDialog({title: 'Meal time', content: <TimePicker value={time} onSave={next => {onTime(next); closeDialog();}}/>})} style={t.field}><AppIcon name="clock" size={18}/><View><Text style={t.caption}>Time</Text><Text style={t.value}>{formatClock(time)}</Text></View></Pressable>
 </View>;
}
