import type { PluginWorkspacePanelProps } from "@getpaseo/plugin/client";
import { useRpc, useWorkspace } from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { commitFilesRpc, commitPatchRpc, graphPageRpc, type CommitFile } from "../shared/git-graph";
import { BranchPicker } from "./branch-picker";
import {
  closeCommitDetail,
  failCommitDetail,
  initialCommitDetail,
  openCommitDetail,
  receiveCommitDetail,
} from "./commit-detail-state";
import { closePatch, initialPatchState, openPatch, receivePatch } from "./patch-state";
import { GraphEmpty, GraphList } from "./graph-list";
import {
  mergeGraphPage,
  receiveFirstGraphPage,
  toDisplayRows,
  visibleGraphError,
  type GraphClientState,
} from "./graph-rows";
import { graphErrorCopy } from "./git-error";

const PAGE_SIZE = 200;

export function GitGraphPanel({ theme, layout, workspaceId }: PluginWorkspacePanelProps) {
  const workspace = useWorkspace(workspaceId, (value) => ({ directory: value.directory }));
  const getPage = useRpc(graphPageRpc);
  const getFiles = useRpc(commitFilesRpc);
  const getPatch = useRpc(commitPatchRpc);
  const [state, setState] = useState<GraphClientState | null>(null);
  const [detail, setDetail] = useState(initialCommitDetail);
  const [patchState, setPatchState] = useState(initialPatchState);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [panelWidth, setPanelWidth] = useState<number | null>(null);
  const [selectedRef, setSelectedRef] = useState<string | null>(null);
  const [branchPickerOpen, setBranchPickerOpen] = useState(false);
  const generation = useRef(0);
  const directory = workspace?.directory ?? null;
  const compact = layout.compact || (panelWidth !== null && panelWidth < 640);

  const loadFirstPage = useCallback(async (ref: string | null) => {
    if (!directory) return;
    const currentGeneration = generation.current + 1;
    generation.current = currentGeneration;
    setDetail((current) => closeCommitDetail(current));
    setPatchState((current) => closePatch(current));
    setLoading(true);
    setLoadingMore(false);
    setRequestError(null);
    try {
      const page = await getPage({
        directory,
        limit: PAGE_SIZE,
        ...(ref ? { ref } : {}),
      });
      if (generation.current === currentGeneration) {
        setState((current) => receiveFirstGraphPage(current, page, currentGeneration));
      }
    } catch (error) {
      if (generation.current === currentGeneration) {
        setRequestError(error instanceof Error ? error.message : String(error));
      }
    } finally {
      if (generation.current === currentGeneration) setLoading(false);
    }
  }, [directory, getPage]);

  useEffect(() => {
    setState(null);
    setSelectedRef(null);
    void loadFirstPage(null);
  }, [loadFirstPage]);

  const loadMore = useCallback(async () => {
    if (
      !directory ||
      !state ||
      !state.hasMore ||
      !state.nextCursor ||
      loading ||
      loadingMore
    ) {
      return;
    }
    const currentGeneration = generation.current;
    const cursor = state.nextCursor;
    setLoadingMore(true);
    try {
      const page = await getPage({
        directory,
        cursor,
        limit: PAGE_SIZE,
        ...(selectedRef ? { ref: selectedRef } : {}),
      });
      if (generation.current === currentGeneration) {
        setState((current) =>
          current ? mergeGraphPage(current, page, currentGeneration) : current,
        );
      }
    } catch (error) {
      if (generation.current === currentGeneration) {
        setRequestError(error instanceof Error ? error.message : String(error));
      }
    } finally {
      if (generation.current === currentGeneration) setLoadingMore(false);
    }
  }, [directory, getPage, loading, loadingMore, selectedRef, state]);

  const displayRows = useMemo(
    () =>
      state
        ? toDisplayRows(
            state.commits,
            state.refs,
            state.workingTree,
            selectedRef === null || selectedRef === state.head.branch,
          )
        : [],
    [selectedRef, state],
  );

  const selectHistory = useCallback(
    (ref: string | null) => {
      setSelectedRef(ref);
      void loadFirstPage(ref);
    },
    [loadFirstPage],
  );

  const toggleCommit = useCallback(
    (hash: string) => {
      if (!directory) return;
      if (detail.selectedHash === hash) {
        setDetail((current) => closeCommitDetail(current));
        setPatchState((current) => closePatch(current));
        return;
      }

      const nextGeneration = detail.generation + 1;
      setDetail((current) => openCommitDetail(current, hash, nextGeneration));
      setPatchState((current) => closePatch(current));
      void getFiles({ directory, hash })
        .then((result) => {
          if (result.error) {
            setDetail((current) =>
              failCommitDetail(current, hash, nextGeneration, result.error ?? "Could not read files"),
            );
          } else {
            setDetail((current) =>
              receiveCommitDetail(current, hash, nextGeneration, result.files),
            );
          }
        })
        .catch((error: unknown) => {
          setDetail((current) =>
            failCommitDetail(
              current,
              hash,
              nextGeneration,
              error instanceof Error ? error.message : String(error),
            ),
          );
        });
    },
    [detail.generation, detail.selectedHash, directory, getFiles],
  );

  const selectFile = useCallback(
    (file: CommitFile) => {
      if (!directory || !detail.selectedHash) return;
      const hash = detail.selectedHash;
      const nextGeneration = patchState.generation + 1;
      setPatchState((current) => openPatch(current, file, nextGeneration));
      if (file.binary) {
        setPatchState((current) =>
          receivePatch(current, file.path, nextGeneration, {
            patch: "",
            binary: true,
            error: null,
          }),
        );
        return;
      }

      void getPatch({
        directory,
        hash,
        path: file.path,
        ...(file.oldPath ? { oldPath: file.oldPath } : {}),
      })
        .then((result) => {
          setPatchState((current) => receivePatch(current, file.path, nextGeneration, result));
        })
        .catch((error: unknown) => {
          setPatchState((current) =>
            receivePatch(current, file.path, nextGeneration, {
              patch: "",
              binary: false,
              error: error instanceof Error ? error.message : String(error),
            }),
          );
        });
    },
    [detail.selectedHash, directory, getPatch, patchState.generation],
  );

  if (!workspace) {
    return <GraphEmpty title="Workspace unavailable" theme={theme} />;
  }

  const branchLabel = selectedRef ?? "All branches";
  const error = visibleGraphError(requestError, state?.error ?? null);
  const errorCopy = error ? graphErrorCopy(error) : null;

  return (
    <View
      onLayout={(event) => setPanelWidth(event.nativeEvent.layout.width)}
      style={{ flex: 1, minWidth: 0, overflow: "hidden", backgroundColor: theme.colors.surface0 }}
    >
      <View
        style={{
          height: 38,
          paddingHorizontal: 7,
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          backgroundColor: theme.colors.surface1,
          borderBottomWidth: 1,
          borderBottomColor: theme.colors.border,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Refresh Git Graph"
          disabled={loading}
          onPress={() => void loadFirstPage(selectedRef)}
          style={{
            width: 26,
            height: 26,
            borderRadius: 4,
            alignItems: "center",
            justifyContent: "center",
            opacity: loading ? 0.5 : 1,
          }}
        >
          <Icon name="RefreshCw" size={15} color={theme.colors.foreground} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Choose branch history"
          accessibilityState={{ expanded: branchPickerOpen }}
          onPress={() => setBranchPickerOpen(true)}
          style={({ pressed }) => ({
            maxWidth: compact ? 190 : 300,
            height: 29,
            paddingHorizontal: 10,
            flexDirection: "row",
            alignItems: "center",
            gap: 5,
            borderRadius: 6,
            backgroundColor: pressed ? theme.colors.surface2 : `${theme.colors.accent}18`,
            borderWidth: 1,
            borderColor: `${theme.colors.accent}55`,
          })}
        >
          <Icon name="GitBranch" size={14} color={theme.colors.accent} />
          <Text
            numberOfLines={1}
            ellipsizeMode="middle"
            style={{
              minWidth: 0,
              flexShrink: 1,
              color: theme.colors.foreground,
              fontSize: 13,
              fontWeight: "600",
            }}
          >
            {branchLabel}
          </Text>
          <Icon name="ChevronDown" size={14} color={theme.colors.foregroundMuted} />
        </Pressable>
        <View style={{ flex: 1 }} />
        {loading ? <ActivityIndicator size="small" color={theme.colors.foregroundMuted} /> : null}
      </View>

      {error && displayRows.length > 0 ? (
        <View
          style={{
            paddingHorizontal: 10,
            paddingVertical: 6,
            backgroundColor: `${theme.colors.statusDanger}18`,
            borderBottomWidth: 1,
            borderBottomColor: `${theme.colors.statusDanger}66`,
          }}
        >
          <Text style={{ color: theme.colors.statusDanger, fontSize: 11.5 }}>
            {errorCopy?.title ?? "Refresh failed"} · {errorCopy?.detail ?? error}
          </Text>
        </View>
      ) : null}

      {error && displayRows.length === 0 ? (
        <GraphEmpty
          title={errorCopy?.title ?? "Git unavailable"}
          detail={errorCopy?.detail}
          theme={theme}
        />
      ) : displayRows.length === 0 && !loading ? (
        <GraphEmpty
          title={state?.head.sha ? "No commits found" : "No commits yet"}
          detail={state?.head.sha ? undefined : "The repository has no committed history."}
          theme={theme}
        />
      ) : (
        <GraphList
          rows={displayRows}
          theme={theme}
          compact={compact}
          currentBranch={state?.head.branch ?? null}
          loadingMore={loadingMore}
          onEndReached={() => void loadMore()}
          detail={detail}
          onToggleCommit={toggleCommit}
          onCloseDetail={() => {
            setDetail((current) => closeCommitDetail(current));
            setPatchState((current) => closePatch(current));
          }}
          patchState={patchState}
          onSelectPath={selectFile}
          onBackToFiles={() => setPatchState((current) => closePatch(current))}
        />
      )}
      <BranchPicker
        refs={state?.refs ?? []}
        selectedRef={selectedRef}
        currentBranch={state?.head.branch ?? null}
        open={branchPickerOpen}
        onOpenChange={setBranchPickerOpen}
        onSelect={selectHistory}
        theme={theme}
      />
    </View>
  );
}
