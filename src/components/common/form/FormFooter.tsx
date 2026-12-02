import { Save } from "lucide-react";

import { Button } from "@/components/ui/button";

type FormFooterProps = {
  submitting?: boolean;
  submitText?: string;
  onCancel?: () => void;
};

export default function FormFooter({
  submitting = false,
  submitText = "保存",
  onCancel,
}: FormFooterProps) {
  return (
    <div className="flex justify-end gap-3 border-t pt-4">
      {onCancel && (
        <Button
          type="button"
          variant="outline"
          disabled={submitting}
          onClick={onCancel}
        >
          取消
        </Button>
      )}

      <Button type="submit" disabled={submitting}>
        <Save />

        {submitting ? "正在保存..." : submitText}
      </Button>
    </div>
  );
}