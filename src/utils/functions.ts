import { notifications } from "@mantine/notifications";
import { open, save } from "@tauri-apps/plugin-dialog";
import { readFile, readTextFile, writeFile } from "@tauri-apps/plugin-fs";
import { isTauri } from "@/utils/isTauri";

interface DialogFilter {
  name: string;
  extensions: string[];
}

type FileType = "text" | "binary";

type ResponseType<T extends FileType> = T extends "text" ? string : Uint8Array;

/** The browser has no save dialog of its own, so the file goes to the downloads folder. */
function download(contents: BlobPart, name: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([contents]));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function pickInBrowser(extensions: string[]): Promise<File | undefined> {
  return new Promise(resolve => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = extensions.map(e => `.${e}`).join(",");
    input.onchange = () => resolve(input.files?.[0]);
    input.oncancel = () => resolve(undefined);
    input.click();
  });
}

export async function openFileAndGetData<T extends FileType>(
  title: string,
  dialogFilter: DialogFilter[],
  fileType: T
): Promise<ResponseType<T>> {
  if (!isTauri()) {
    const picked = await pickInBrowser(dialogFilter.flatMap(f => f.extensions));
    if (!picked) throw new Error("No file selected");
    return (
      fileType === "text" ? await picked.text() : new Uint8Array(await picked.arrayBuffer())
    ) as ResponseType<T>;
  }
  const file = await open({
    title: title,
    directory: false,
    multiple: false,
    filters: dialogFilter,
  });

  if (!file) {
    throw notifications.show({
      title: "Error!",
      message: "No file selected",
      color: "red",
    });
  } else {
    const data =
      fileType === "text"
        ? ((await readTextFile(file as string)) as unknown as Promise<ResponseType<T>>)
        : ((await readFile(file as string)) as unknown as Promise<ResponseType<T>>);
    return data;
  }
}

export async function saveDataToFile(
  contents: string,
  title: string,
  filters: DialogFilter[],
  notification?: { message: string; title: string },
  /** A full file name to suggest. */
  name = `devbox.${filters[0]?.extensions[0] ?? "txt"}`
) {
  if (!isTauri()) return download(contents, name);
  const path = await save({
    title,
    filters,
    defaultPath: name,
  });

  if (!path) {
    throw notifications.show({
      title: "Error!",
      message: "No path selected",
      color: "red",
    });
  }

  const data = new TextEncoder().encode(contents);

  await writeFile(path, data).then(() => {
    notifications.show({
      title: notification?.title || "Success!",
      message: notification?.message || "File saved successfully",
      color: "green",
    });
  });
}

export async function saveBinaryToFile(
  bytes: Uint8Array,
  title: string,
  filters: DialogFilter[],
  notification?: { message: string; title: string },
  name = `devbox.${filters[0]?.extensions[0] ?? "bin"}`
) {
  if (!isTauri()) return download(bytes, name);
  const path = await save({ title, filters, defaultPath: name });

  if (!path) {
    throw notifications.show({
      title: "Error!",
      message: "No path selected",
      color: "red",
    });
  }

  await writeFile(path, bytes).then(() => {
    notifications.show({
      title: notification?.title || "Success!",
      message: notification?.message || "File saved successfully",
      color: "green",
    });
  });
}
