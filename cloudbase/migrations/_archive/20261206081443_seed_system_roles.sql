INSERT INTO public.roles (code, name, description, is_system)
VALUES
  ('super_admin', '超级管理员', '管理整个系统，拥有全部权限', TRUE),
  ('education', '教务', '负责客户、学员和课程安排', TRUE),
  ('teacher', '教师', '负责教学任务和上课记录', TRUE),
  ('agent', '代理', '负责客户拓展和转化', TRUE),
  ('finance', '财务', '负责收入、课时和结算', TRUE),
  ('parent', '家长', '查看孩子的学习情况', TRUE);