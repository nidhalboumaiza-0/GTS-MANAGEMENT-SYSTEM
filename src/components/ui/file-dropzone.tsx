"use client";

import * as React from "react";
import { AlertCircle, FileText, UploadCloud, X } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { Button } from "./button";

interface FileDropzoneProps {
  id?: string;
  accept?: string[];
  maxSizeBytes?: number;
  multiple?: boolean;
  files: File[];
  onFilesChange: (files: File[]) => void;
  disabled?: boolean;
  className?: string;
}

const DEFAULT_ACCEPT = ["application/pdf", "image/jpeg", "image/png"];
const DEFAULT_MAX_BYTES = 10 * 1024 * 1024;

export function FileDropzone({
  id,
  accept = DEFAULT_ACCEPT,
  maxSizeBytes = DEFAULT_MAX_BYTES,
  multiple = true,
  files,
  onFilesChange,
  disabled = false,
  className,
}: FileDropzoneProps) {
  const t = useTranslations("ui.fileDropzone");
  const tCommon = useTranslations("common");
  const format = useFormatter();
  const inputRef = React.useRef<HTMLInputElement>(null);
  const generatedId = React.useId();
  const inputId = id ?? generatedId;

  const [dragging, setDragging] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const maxMb = Math.round(maxSizeBytes / (1024 * 1024));

  function validateAndAdd(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;

    const accepted: File[] = [];
    for (const file of Array.from(fileList)) {
      const isTypeOk =
        accept.length === 0 ||
        accept.includes(file.type) ||
        accept.some((mime) => {
          if (mime === "application/pdf") return file.name.toLowerCase().endsWith(".pdf");
          if (mime === "image/jpeg") return /\.(jpe?g)$/i.test(file.name);
          if (mime === "image/png") return /\.png$/i.test(file.name);
          return false;
        });

      if (!isTypeOk) {
        setError(t("invalidType"));
        return;
      }

      if (file.size > maxSizeBytes) {
        setError(t("fileTooLarge", { maxMb }));
        return;
      }

      accepted.push(file);
    }

    setError(null);
    onFilesChange(multiple ? [...files, ...accepted] : accepted.slice(0, 1));
  }

  function removeAt(index: number) {
    onFilesChange(files.filter((_, i) => i !== index));
  }

  return (
    <div className={cn("space-y-3 text-start", className)}>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (!disabled) {
            validateAndAdd(e.dataTransfer.files);
          }
        }}
        className={cn(
          "flex flex-col items-center justify-center gap-3 rounded-card border-2 border-dashed p-6 text-center transition-colors duration-fast",
          dragging
            ? "border-primary bg-primary-subtle"
            : "border-border-strong bg-surface hover:bg-muted/40",
          disabled && "pointer-events-none opacity-60",
        )}
      >
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          multiple={multiple}
          accept={accept.join(",")}
          disabled={disabled}
          className="sr-only"
          onChange={(e) => {
            validateAndAdd(e.target.files);
            e.target.value = "";
          }}
        />
        <div className="flex size-11 items-center justify-center rounded-full bg-primary-subtle text-primary">
          <UploadCloud className="size-5" aria-hidden="true" />
        </div>
        <div className="space-y-1">
          <p className="text-sm font-medium text-foreground">{t("title")}</p>
          <p className="text-xs text-muted-foreground">
            {t("subtitle", { maxMb })}
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          disabled={disabled}
          onClick={() => inputRef.current?.click()}
        >
          {t("browse")}
        </Button>
      </div>

      {error ? (
        <p
          role="alert"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-danger-fg"
        >
          <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : null}

      {files.length > 0 ? (
        <ul className="space-y-2">
          {files.map((file, index) => (
            <li
              key={`${file.name}-${file.size}-${index}`}
              className="flex items-center justify-between gap-3 rounded-control border border-border bg-surface px-3 py-2 text-sm"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <FileText
                  className="size-4 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <span className="truncate font-medium text-foreground">
                  {file.name}
                </span>
                <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                  {format.number(Math.max(1, Math.round(file.size / 1024)))} KB
                </span>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`${tCommon("remove")}: ${file.name}`}
                onClick={() => removeAt(index)}
              >
                <X className="size-4" aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
