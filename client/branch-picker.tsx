import type { PluginWorkspacePanelProps } from "@getpaseo/plugin/client";
import { Icon, Modal, ScrollView } from "@getpaseo/plugin/client/react-native";
import { useMemo } from "react";
import { Pressable, Text, View } from "react-native";
import type { GitRef } from "../shared/git-graph";
import { buildBranchOptions, type BranchOption } from "./branch-options";

function OptionRow({
  label,
  detail,
  selected,
  icon,
  theme,
  onPress,
}: {
  label: string;
  detail?: string;
  selected: boolean;
  icon: string;
  theme: PluginWorkspacePanelProps["theme"];
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 38,
        paddingHorizontal: 10,
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        borderRadius: 6,
        backgroundColor: selected
          ? `${theme.colors.accent}18`
          : pressed
            ? theme.colors.surface2
            : "transparent",
      })}
    >
      <Icon
        name={icon}
        size={15}
        color={selected ? theme.colors.accent : theme.colors.foregroundMuted}
      />
      <Text
        numberOfLines={1}
        ellipsizeMode="middle"
        style={{
          flex: 1,
          minWidth: 0,
          color: selected ? theme.colors.foreground : theme.colors.foregroundMuted,
          fontSize: 14,
          fontWeight: selected ? "600" : "400",
        }}
      >
        {label}
      </Text>
      {detail ? (
        <View
          style={{
            paddingHorizontal: 5,
            paddingVertical: 1,
            borderRadius: 4,
            backgroundColor: `${theme.colors.accent}18`,
          }}
        >
          <Text style={{ color: theme.colors.accent, fontSize: 11, fontWeight: "600" }}>
            {detail}
          </Text>
        </View>
      ) : null}
      {selected ? <Icon name="Check" size={15} color={theme.colors.accent} /> : null}
    </Pressable>
  );
}

function BranchSection({
  title,
  options,
  selectedRef,
  theme,
  onSelect,
}: {
  title: string;
  options: BranchOption[];
  selectedRef: string | null;
  theme: PluginWorkspacePanelProps["theme"];
  onSelect: (ref: string) => void;
}) {
  if (options.length === 0) return null;
  return (
    <View style={{ gap: 3 }}>
      <Text
        style={{
          paddingHorizontal: 10,
          color: theme.colors.foregroundMuted,
          fontSize: 11,
          fontWeight: "700",
          letterSpacing: 0.65,
        }}
      >
        {title}
      </Text>
      {options.map((option) => (
        <OptionRow
          key={`${option.kind}:${option.value}`}
          label={option.label}
          detail={option.current ? "current" : undefined}
          selected={selectedRef === option.value}
          icon={option.kind === "remote" ? "Cloud" : "GitBranch"}
          theme={theme}
          onPress={() => onSelect(option.value)}
        />
      ))}
    </View>
  );
}

export function BranchPicker({
  refs,
  selectedRef,
  currentBranch,
  open,
  onOpenChange,
  onSelect,
  theme,
}: {
  refs: GitRef[];
  selectedRef: string | null;
  currentBranch: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (ref: string | null) => void;
  theme: PluginWorkspacePanelProps["theme"];
}) {
  const groups = useMemo(() => buildBranchOptions(refs, currentBranch), [currentBranch, refs]);
  const choose = (ref: string | null) => {
    onOpenChange(false);
    onSelect(ref);
  };

  return (
    <Modal
      title="Branch history"
      icon={<Icon name="GitBranch" size={18} color={theme.colors.foregroundMuted} />}
      open={open}
      onOpenChange={onOpenChange}
    >
      <Modal.Content contentContainerStyle={{ gap: 14 }}>
        <OptionRow
          label="All branches"
          selected={selectedRef === null}
          icon="History"
          theme={theme}
          onPress={() => choose(null)}
        />
        <ScrollView style={{ maxHeight: 380 }} contentContainerStyle={{ gap: 14 }}>
          <BranchSection
            title="LOCAL"
            options={groups.local}
            selectedRef={selectedRef}
            theme={theme}
            onSelect={choose}
          />
          <BranchSection
            title="REMOTE"
            options={groups.remote}
            selectedRef={selectedRef}
            theme={theme}
            onSelect={choose}
          />
        </ScrollView>
      </Modal.Content>
    </Modal>
  );
}
