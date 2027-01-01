import { CopyButton } from "@/components/CopyButton";
import { Empty, formatBytes, Pane, SETTINGS_COLUMNS, Split, Workspace } from "@/components/Pane";
import { ResultRow } from "@/components/ResultRow";
import { openExternal } from "@/utils/openExternal";
import { Button, Group, NativeSelect, Text, TextInput } from "@mantine/core";
import { useEffect, useMemo, useState } from "react";
import { BsBoxSeam } from "react-icons/bs";
import classes from "./bundle.module.css";

interface DependencyInfo {
  name: string;
  version: string;
  size: number;
  gzip: number;
  dependencies?: DependencyInfo[];
  level: number;
}

interface PackageInfo {
  name: string;
  version: string;
  description: string;
  size: number; // estimated
  gzip: number; // estimated
  dependencyCount: number;
  hasJSModule: boolean;
  hasJSNext: boolean;
  hasSideEffects: boolean;
  repository?: string;
  homepage?: string;
  dependencies?: DependencyInfo[];
  unpackedSize?: number;
  tarballSize?: number;
  keywords?: string[];
  license?: string;
  lastPublished?: string;
  dependencyTree?: { [key: string]: DependencyInfo };
}

type Row = { key: string; dep: DependencyInfo; depth: number; total: number };

/** A package's own size plus everything it brings in. */
function withNested(dep: DependencyInfo): number {
  return (dep.dependencies ?? []).reduce((sum, d) => sum + withNested(d), dep.size);
}

/** The tree as rows, heaviest branch first. */
function toRows(deps: DependencyInfo[], depth = 0, path = ""): Row[] {
  return [...deps]
    .sort((a, b) => withNested(b) - withNested(a))
    .flatMap(dep => {
      const key = `${path}/${dep.name}`;
      return [
        { key, dep, depth, total: withNested(dep) },
        ...toRows(dep.dependencies ?? [], depth + 1, key),
      ];
    });
}

/** npm stores repositories as git+ssh and similar. Browsers want plain https. */
function webUrl(repository?: string): string | undefined {
  const url = repository
    ?.replace(/^git\+/, "")
    .replace(/^ssh:\/\/git@/, "https://")
    .replace(/^git:/, "https:")
    .replace(/\.git$/, "");
  return url?.startsWith("http") ? url : undefined;
}

export default function Bundlephobia() {
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [currentPackage, setCurrentPackage] = useState<PackageInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [maxDepth, setMaxDepth] = useState(2); // Configurable dependency depth

  // Cache for dependency info to avoid duplicate fetches
  const [dependencyCache, setDependencyCache] = useState<{ [key: string]: DependencyInfo }>({});

  // Clear cache when depth changes to ensure fresh analysis
  useEffect(() => {
    setDependencyCache({});
  }, [maxDepth]);

  const fetchDependencyInfo = async (
    packageName: string,
    maxDepth: number = 3,
    currentDepth: number = 0
  ): Promise<DependencyInfo | null> => {
    if (currentDepth >= maxDepth) return null;

    // Check cache first
    const cacheKey = `${packageName}@${currentDepth}`;
    if (dependencyCache[cacheKey]) {
      return dependencyCache[cacheKey];
    }

    try {
      const response = await fetch(`https://registry.npmjs.org/${encodeURIComponent(packageName)}`);
      if (!response.ok) return null;

      const data = await response.json();
      const latestVersion = data["dist-tags"]?.latest;
      if (!latestVersion) return null;

      const versionData = data.versions[latestVersion];
      const unpackedSize = versionData.dist?.unpackedSize || versionData.dist?.size * 3 || 15000;

      // Better size estimation based on depth and package type
      let sizeMultiplier: number;
      if (currentDepth === 0) {
        sizeMultiplier = 0.4; // Main dependencies
      } else if (currentDepth === 1) {
        sizeMultiplier = 0.25; // Second level
      } else {
        sizeMultiplier = 0.15; // Third level and beyond
      }

      const estimatedSize = Math.floor(unpackedSize * sizeMultiplier);
      const estimatedGzip = Math.floor(estimatedSize * 0.3);

      // Recursively fetch nested dependencies with better limits
      const nestedDependencies: DependencyInfo[] = [];
      if (currentDepth < maxDepth - 1) {
        const depNames = Object.keys(versionData.dependencies || {});
        let limitPerLevel: number;

        if (currentDepth === 0) {
          limitPerLevel = 10; // More for first level
        } else if (currentDepth === 1) {
          limitPerLevel = 6; // Moderate for second level
        } else {
          limitPerLevel = 3; // Few for deeper levels
        }

        const selectedDeps = depNames.slice(0, limitPerLevel);

        // Fetch dependencies in batches to avoid overwhelming the API
        const batchSize = 3;
        for (let i = 0; i < selectedDeps.length; i += batchSize) {
          const batch = selectedDeps.slice(i, i + batchSize);
          const batchPromises = batch.map(depName =>
            fetchDependencyInfo(depName, maxDepth, currentDepth + 1)
          );
          const batchResults = await Promise.all(batchPromises);
          nestedDependencies.push(
            ...batchResults.filter((dep): dep is DependencyInfo => dep !== null)
          );

          // Small delay between batches to be nice to npm registry
          if (i + batchSize < selectedDeps.length) {
            await new Promise(resolve => setTimeout(resolve, 100));
          }
        }
      }

      const depInfo: DependencyInfo = {
        name: packageName,
        version: latestVersion,
        size: estimatedSize,
        gzip: estimatedGzip,
        level: currentDepth,
        dependencies: nestedDependencies.length > 0 ? nestedDependencies : undefined,
      };

      // Update cache with depth-specific key
      setDependencyCache(prev => ({ ...prev, [cacheKey]: depInfo }));

      return depInfo;
    } catch (err) {
      console.warn(`Failed to fetch dependency info for ${packageName}:`, err);
      return null;
    }
  };

  const fetchPackageInfo = async (packageName: string): Promise<PackageInfo | null> => {
    try {
      // Fetch from npm registry API
      const response = await fetch(`https://registry.npmjs.org/${encodeURIComponent(packageName)}`);

      if (!response.ok) {
        throw new Error(`npm has no package called ${packageName}. Check the spelling.`);
      }

      const data = await response.json();
      const latestVersion = data["dist-tags"]?.latest;

      if (!latestVersion) {
        throw new Error(`No latest version found for "${packageName}"`);
      }

      const versionData = data.versions[latestVersion];

      // Estimate bundle size based on tarball size and unpacked size
      const tarballSize = versionData.dist?.unpackedSize || versionData.dist?.size || 0;
      const unpackedSize = versionData.dist?.unpackedSize || tarballSize * 3; // Rough estimate

      // Estimate minified size (roughly 30-40% of unpacked for JS packages)
      const estimatedMinifiedSize = Math.floor(unpackedSize * 0.35);
      // Estimate gzipped size (roughly 25-30% of minified)
      const estimatedGzipSize = Math.floor(estimatedMinifiedSize * 0.28);

      // Check for modern JS features
      const hasESModule = !!(
        versionData.module ||
        versionData.exports ||
        (versionData.main && versionData.main.includes(".mjs"))
      );
      const hasJSNext = !!(versionData.esnext || versionData["jsnext:main"]);
      const hasSideEffects = versionData.sideEffects !== false;

      // Count dependencies
      const dependencies = Object.keys(versionData.dependencies || {});
      const dependencyCount = dependencies.length;

      // Fetch dependency information with configurable depth analysis
      const dependencyInfoPromises = dependencies.slice(0, 15).map(
        dep => fetchDependencyInfo(dep, maxDepth, 0) // Use configurable maxDepth
      );

      const dependencyInfos = await Promise.all(dependencyInfoPromises);
      const validDependencies = dependencyInfos.filter(
        (dep): dep is DependencyInfo => dep !== null
      );

      return {
        name: data.name,
        version: latestVersion,
        description: data.description || versionData.description || "No description available",
        size: estimatedMinifiedSize,
        gzip: estimatedGzipSize,
        dependencyCount,
        hasJSModule: hasESModule,
        hasJSNext: hasJSNext,
        hasSideEffects: hasSideEffects,
        repository: data.repository?.url || versionData.repository?.url,
        homepage: data.homepage || versionData.homepage,
        unpackedSize: unpackedSize,
        tarballSize: tarballSize,
        keywords: data.keywords || [],
        license: data.license || versionData.license || "Unknown",
        lastPublished: data.time?.[latestVersion],
        dependencies: validDependencies,
      };
    } catch (err) {
      throw new Error(err instanceof Error ? err.message : "Failed to fetch package information");
    }
  };

  const handleSearch = async () => {
    if (!searchQuery.trim()) {
      setError("Enter a package name first.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const packageInfo = await fetchPackageInfo(searchQuery.trim());

      if (packageInfo) {
        setCurrentPackage(packageInfo);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch package information");
    } finally {
      setLoading(false);
    }
  };

  const rows = useMemo(() => toRows(currentPackage?.dependencies ?? []), [currentPackage]);
  const depsSize = (currentPackage?.dependencies ?? []).reduce((sum, d) => sum + withNested(d), 0);
  const total = (currentPackage?.size ?? 0) + depsSize;
  const share = (size: number) => `${Math.max(1, (size / total) * 100)}%`;
  const source = webUrl(currentPackage?.repository);

  return (
    <Workspace>
      <Group gap={8} align="flex-end" wrap="nowrap">
        <TextInput
          flex={1}
          label="npm package"
          placeholder="date-fns"
          value={searchQuery}
          onChange={e => setSearchQuery(e.currentTarget.value)}
          onKeyDown={e => e.key === "Enter" && handleSearch()}
          styles={{ input: { fontFamily: "var(--mono)" } }}
        />
        <NativeSelect
          label="Look into"
          value={maxDepth.toString()}
          onChange={e => setMaxDepth(parseInt(e.currentTarget.value))}
          data={[
            { value: "1", label: "Direct dependencies" },
            { value: "2", label: "Their dependencies too" },
          ]}
          w={210}
        />
        <Button onClick={handleSearch} loading={loading}>
          Check size
        </Button>
      </Group>
      {error || !currentPackage ? (
        <Split columns="minmax(0, 1fr)">
          <Empty icon={<BsBoxSeam />}>
            {error ? (
              <Text span inherit c="red.3" role="alert">
                {error}
              </Text>
            ) : loading ? (
              "Reading the package and its dependencies from npm."
            ) : (
              "Enter a package to see about how much it adds to your bundle, and which dependencies weigh the most."
            )}
          </Empty>
        </Split>
      ) : (
        <Split columns={SETTINGS_COLUMNS}>
          <Pane
            label="Package"
            padded
            action={
              <CopyButton
                value={`npm install ${currentPackage.name}`}
                variant="light"
                fullWidth={false}
                label="Copy install command"
              />
            }
            footer="Estimated from the published files, not a real build."
          >
            <div>
              <Text fz={24} fw={660} lh={1.2} style={{ overflowWrap: "anywhere" }}>
                {currentPackage.name}
              </Text>
              <Text size="sm" c="dimmed" mt={6}>
                {currentPackage.description}
              </Text>
            </div>
            <dl className={classes.sizes}>
              <div>
                <dt>
                  {currentPackage.dependencyCount > 15
                    ? "With dependencies, at least"
                    : "With dependencies"}
                </dt>
                <dd>{formatBytes(total)}</dd>
              </div>
              <div>
                <dt>On its own, gzipped</dt>
                <dd>{formatBytes(currentPackage.gzip)}</dd>
              </div>
            </dl>
            <div>
              <ResultRow copy={false} label="Version" value={currentPackage.version} />
              <ResultRow copy={false} label="License" value={currentPackage.license ?? "Unknown"} />
              <ResultRow
                copy={false}
                label="ES module"
                value={currentPackage.hasJSModule ? "Yes" : "No"}
              />
              <ResultRow
                copy={false}
                label="Side effects"
                value={currentPackage.hasSideEffects ? "Not ruled out" : "None"}
              />
            </div>
            <Group gap={8}>
              <Button
                size="xs"
                variant="light"
                onClick={() => openExternal(`https://www.npmjs.com/package/${currentPackage.name}`)}
              >
                Open on npm
              </Button>
              {source && (
                <Button size="xs" variant="light" onClick={() => openExternal(source)}>
                  Open source code
                </Button>
              )}
              {currentPackage.homepage && (
                <Button
                  size="xs"
                  variant="light"
                  onClick={() => openExternal(currentPackage.homepage!)}
                >
                  Open website
                </Button>
              )}
            </Group>
          </Pane>
          <Pane
            label="What takes up the space"
            footer={`${currentPackage.dependencyCount} direct ${
              currentPackage.dependencyCount === 1 ? "dependency" : "dependencies"
            }${currentPackage.dependencyCount > 15 ? ", first 15 checked" : ""}`}
          >
            <ol className={classes.weights}>
              <li data-main>
                <span>{currentPackage.name}</span>
                <span>{formatBytes(currentPackage.size)}</span>
                <i style={{ width: share(currentPackage.size) }} />
              </li>
              {rows.map(({ key, dep, depth, total: size }) => (
                <li key={key} style={{ "--depth": depth } as React.CSSProperties}>
                  <span>
                    {dep.name} <small>{dep.version}</small>
                  </span>
                  <span>{formatBytes(size)}</span>
                  <i style={{ width: share(size) }} />
                </li>
              ))}
            </ol>
          </Pane>
        </Split>
      )}
    </Workspace>
  );
}
