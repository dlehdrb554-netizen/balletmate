/**
 * 계정 화면 공통 입력 모양 (Figma "계정 — 로그인 · 회원가입 · 회원 정보 등록", node 179:3168).
 * 회원가입 · 회원 정보 등록 화면이 같이 쓴다. 입력창 48/12, 라벨 13/700, 도움말 12.
 */
import React, { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from "react-native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { palette } from "../lib/tokens";

export const OK_GREEN = "#18794E";
export const ERROR_RED = "#C2413A";

export const PASSWORD_RULES: { label: string; test: (v: string) => boolean }[] = [
  { label: "8자 이상", test: v => v.length >= 8 },
  { label: "영문 대문자", test: v => /[A-Z]/.test(v) },
  { label: "영문 소문자", test: v => /[a-z]/.test(v) },
  { label: "숫자", test: v => /[0-9]/.test(v) },
  { label: "특수문자", test: v => /[^A-Za-z0-9]/.test(v) },
];

/** 라벨 + 입력창 + 아래 도움말(오류면 빨강). ok면 칸 오른쪽에 ✓, secure면 눈 아이콘. */
export function AccountField(props: TextInputProps & {
  label: string; help?: string; error?: string | null; ok?: boolean; secure?: boolean; children?: React.ReactNode;
}) {
  const { label, help, error, ok, secure, children, style, ...input } = props;
  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(false);
  const borderColor = error ? ERROR_RED : focused ? palette.brand : palette.stroke;
  return (
    <View style={s.group}>
      <Text style={s.label}>{label}</Text>
      <View style={[s.box, { borderColor }]}>
        <TextInput
          {...input}
          secureTextEntry={secure ? !visible : input.secureTextEntry}
          placeholderTextColor={palette.sub}
          onFocus={e => { setFocused(true); input.onFocus?.(e); }}
          onBlur={e => { setFocused(false); input.onBlur?.(e); }}
          style={[s.input, style]}
          accessibilityLabel={label}
        />
        {ok && !secure && <Ionicons name="checkmark" size={20} color={OK_GREEN} style={{ marginRight: 4 }} />}
        {secure && (
          <Pressable onPress={() => setVisible(v => !v)} hitSlop={8} style={s.eye} accessibilityRole="button" accessibilityLabel={visible ? "비밀번호 숨기기" : "비밀번호 표시"} accessibilityState={{ selected: visible }}>
            <MaterialCommunityIcons name={visible ? "eye-off-outline" : "eye-outline"} size={22} color={palette.sub} />
          </Pressable>
        )}
      </View>
      {children}
      {!!error ? <Text style={[s.help, { color: ERROR_RED }]}>{error}</Text> : !!help && <Text style={s.help}>{help}</Text>}
    </View>
  );
}

/** 비밀번호 조건 5개를 한 줄씩 감싸며 ✓로 보여 준다. */
export function PasswordRuleList({ value }: { value: string }) {
  return (
    <View style={s.rules} accessibilityLabel="비밀번호 조건: 8자 이상 · 영문 대문자 · 영문 소문자 · 숫자 · 특수문자 포함">
      {PASSWORD_RULES.map(rule => {
        const ok = rule.test(value);
        return (
          <View key={rule.label} style={s.rule}>
            {ok ? <Ionicons name="checkmark" size={14} color={OK_GREEN} /> : <Text style={s.dot}>·</Text>}
            <Text style={[s.ruleText, ok && { color: OK_GREEN, fontWeight: "500" }]}>{rule.label}</Text>
          </View>
        );
      })}
    </View>
  );
}

export function PrimaryButton({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityState={{ disabled: !!disabled }} style={[s.button, disabled && { opacity: 0.4 }]}>
      <Text style={s.buttonText}>{label}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  group: { gap: 8 },
  label: { fontSize: 13, fontWeight: "700", color: palette.muted },
  box: { height: 48, flexDirection: "row", alignItems: "center", borderWidth: 1, borderRadius: 12, paddingLeft: 16, paddingRight: 4, backgroundColor: palette.surface },
  input: { flex: 1, height: "100%", fontSize: 15, color: palette.ink, padding: 0 },
  eye: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  help: { fontSize: 12, lineHeight: 18, color: palette.sub },
  rules: { flexDirection: "row", flexWrap: "wrap", columnGap: 12, rowGap: 6, paddingTop: 2 },
  rule: { flexDirection: "row", alignItems: "center", gap: 4 },
  dot: { width: 14, textAlign: "center", fontSize: 13, fontWeight: "700", color: palette.sub },
  ruleText: { fontSize: 13, color: palette.sub },
  button: { height: 48, borderRadius: 12, backgroundColor: palette.brand, alignItems: "center", justifyContent: "center" },
  buttonText: { fontSize: 15, fontWeight: "700", color: "#FFFFFF" },
});
