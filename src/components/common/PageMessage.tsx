import {
  Alert,
  AlertDescription,
} from "@/components/ui/alert";

import { Button } from "@/components/ui/button";

type PageMessageProps = {
  message: string;
  destructive?: boolean;
  backText?: string;
  onBack: () => void;
};

// 页面级的提示信息，用于加载失败、记录不存在等情况
export default function PageMessage({
  message,
  destructive = false,
  backText = "返回列表",
  onBack,
}: PageMessageProps) {
  return (
    <div className="space-y-4">
      <Alert variant={destructive ? "destructive" : "default"}>
        <AlertDescription>{message}</AlertDescription>
      </Alert>

      <Button variant="outline" onClick={onBack}>
        {backText}
      </Button>
    </div>
  );
}
