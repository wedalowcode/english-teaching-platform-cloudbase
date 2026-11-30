import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const statistics = [
  {
    title: "客户总数",
    value: "--",
    description: "累计录入客户",
  },
  {
    title: "代理总数",
    value: "--",
    description: "累计合作代理",
  },
  {
    title: "学员总数",
    value: "--",
    description: "当前在册学员",
  },
  {
    title: "教师总数",
    value: "--",
    description: "当前合作教师",
  },
];

export default function DashboardPage() {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">
          工作台
        </h2>

        <p className="text-sm text-muted-foreground">
          欢迎使用英语教学平台管理系统
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {statistics.map((item) => (
          <Card key={item.title}>
            <CardHeader>
              <CardTitle className="text-sm font-medium text-muted-foreground">
                {item.title}
              </CardTitle>
            </CardHeader>

            <CardContent>
              <div className="text-2xl font-bold">
                {item.value}
              </div>

              <p className="mt-1 text-xs text-muted-foreground">
                {item.description}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>平台建设进度</CardTitle>
        </CardHeader>

        <CardContent>
          <p className="text-sm text-muted-foreground">
            当前正在搭建平台基础架构，后续将逐步完成客户、
            代理、学员、教师、课程和财务等业务模块。
          </p>
        </CardContent>
      </Card>
    </div>
  );
}