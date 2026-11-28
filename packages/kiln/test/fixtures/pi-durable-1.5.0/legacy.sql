BEGIN TRANSACTION;
CREATE TABLE conversations (
			id INTEGER PRIMARY KEY,
			owner_conversation_id INTEGER,
			owner_task_id INTEGER,
			record TEXT NOT NULL CHECK (json_valid(record))
		) STRICT;
INSERT INTO "conversations" VALUES(2,NULL,NULL,'{"id":2}');
INSERT INTO "conversations" VALUES(8,NULL,NULL,'{"id":8}');
INSERT INTO "conversations" VALUES(14,NULL,NULL,'{"id":14}');
CREATE TABLE document_revisions (
			document_id INTEGER NOT NULL,
			seq INTEGER NOT NULL,
			kind TEXT NOT NULL CHECK (kind IN ('base', 'delta')),
			version INTEGER NOT NULL,
			content TEXT NOT NULL CHECK (json_valid(content)),
			PRIMARY KEY (document_id, seq)
		) STRICT;
INSERT INTO "document_revisions" VALUES(3,1,'base',3,'{}');
INSERT INTO "document_revisions" VALUES(4,1,'base',1,'{"items":[]}');
INSERT INTO "document_revisions" VALUES(5,1,'base',1,'{"models":{},"tools":{}}');
INSERT INTO "document_revisions" VALUES(6,1,'base',1,'{"sessionId":"fixture-2"}');
INSERT INTO "document_revisions" VALUES(7,1,'base',1,'{"model":{"provider":"faux","modelId":"faux-1"}}');
INSERT INTO "document_revisions" VALUES(10,2,'base',1,'{"items":[]}');
INSERT INTO "document_revisions" VALUES(12,2,'base',1,'{"sessionId":"fixture-8"}');
INSERT INTO "document_revisions" VALUES(13,2,'base',1,'{"model":{"provider":"faux","modelId":"faux-1"}}');
INSERT INTO "document_revisions" VALUES(15,3,'base',3,'{}');
INSERT INTO "document_revisions" VALUES(16,3,'base',1,'{"items":[]}');
INSERT INTO "document_revisions" VALUES(17,3,'base',1,'{"models":{},"tools":{}}');
INSERT INTO "document_revisions" VALUES(18,3,'base',1,'{"sessionId":"fixture-14"}');
INSERT INTO "document_revisions" VALUES(19,3,'base',1,'{"model":{"provider":"faux","modelId":"faux-1"}}');
INSERT INTO "document_revisions" VALUES(20,4,'base',1,'{"kind":"worker","title":"Label worker","lead":{"host":"local","conversationId":2}}');
INSERT INTO "document_revisions" VALUES(21,4,'base',2,'{"generation":1,"items":{"labels":{"kind":"worker","conversationId":8,"title":"Label worker","spawnedAt":978307200000,"state":"running","generation":1,"briefRequestId":"brief","delivery":"thread","taskLifecycle":"explicit"}},"spawnedAt":[978307200000]}');
INSERT INTO "document_revisions" VALUES(22,4,'base',1,'{"items":{"color":{"conversationId":"2","key":"color","question":"Choose a color?","mode":"async","options":[],"status":"pending","revision":1}}}');
INSERT INTO "document_revisions" VALUES(9,8,'base',3,'{"run":{"taskId":28,"inputs":[27],"turns":1,"first":26},"tools":[{"callId":"label-call","name":"ask","taskId":31,"status":"pending"}]}');
INSERT INTO "document_revisions" VALUES(11,8,'base',1,'{"models":{"faux/faux-1":{"input":0,"output":11,"cacheRead":0,"cacheWrite":259,"totalTokens":270,"cost":{"input":0,"output":0,"cacheRead":0,"cacheWrite":0,"total":0}}},"tools":{}}');
INSERT INTO "document_revisions" VALUES(32,11,'base',1,'{"items":{"31":{"conversationId":"8","key":"31","question":"Which synthetic label?","options":[],"status":"pending"}}}');
INSERT INTO "document_revisions" VALUES(10,12,'delta',1,'[["p",["items"],0,0,[{"id":33,"mode":"steer","content":"Use plain text"}]]]');
INSERT INTO "document_revisions" VALUES(9,12,'delta',3,'[["s",["tools",0,"status"],"running"]]');
INSERT INTO "document_revisions" VALUES(10,13,'delta',1,'[["p",["items"],1,0,[{"id":34,"mode":"followUp","content":"Summarize the label"}]]]');
CREATE TABLE documents (
			id INTEGER PRIMARY KEY,
			kind TEXT NOT NULL,
			family INTEGER NOT NULL CHECK (family IN (0, 1)),
			key_value TEXT NOT NULL,
			scope_kind TEXT NOT NULL CHECK (scope_kind IN ('session', 'conversation', 'task')),
			owner_id INTEGER NOT NULL,
			created_at INTEGER NOT NULL,
			retired_at INTEGER,
			record TEXT NOT NULL CHECK (json_valid(record))
		) STRICT;
INSERT INTO "documents" VALUES(3,'"pi.live"',0,'""','conversation',2,1,NULL,'{"id":3,"kind":"pi.live","scope":{"kind":"conversation","conversationId":2},"history":"latest","fork":"initial","createdAt":1}');
INSERT INTO "documents" VALUES(4,'"pi.inbox"',0,'""','conversation',2,1,NULL,'{"id":4,"kind":"pi.inbox","scope":{"kind":"conversation","conversationId":2},"history":"latest","fork":"initial","createdAt":1}');
INSERT INTO "documents" VALUES(5,'"pi.usage"',0,'""','conversation',2,1,NULL,'{"id":5,"kind":"pi.usage","scope":{"kind":"conversation","conversationId":2},"history":"latest","fork":"initial","createdAt":1}');
INSERT INTO "documents" VALUES(6,'"pi.provider"',0,'""','conversation',2,1,NULL,'{"id":6,"kind":"pi.provider","scope":{"kind":"conversation","conversationId":2},"history":"latest","fork":"initial","createdAt":1}');
INSERT INTO "documents" VALUES(7,'"pi.agent"',0,'""','conversation',2,1,NULL,'{"id":7,"kind":"pi.agent","scope":{"kind":"conversation","conversationId":2},"history":"rewindable","fork":"asOf","createdAt":1}');
INSERT INTO "documents" VALUES(9,'"pi.live"',0,'""','conversation',8,2,NULL,'{"id":9,"kind":"pi.live","scope":{"kind":"conversation","conversationId":8},"history":"latest","fork":"initial","createdAt":2}');
INSERT INTO "documents" VALUES(10,'"pi.inbox"',0,'""','conversation',8,2,NULL,'{"id":10,"kind":"pi.inbox","scope":{"kind":"conversation","conversationId":8},"history":"latest","fork":"initial","createdAt":2}');
INSERT INTO "documents" VALUES(11,'"pi.usage"',0,'""','conversation',8,2,NULL,'{"id":11,"kind":"pi.usage","scope":{"kind":"conversation","conversationId":8},"history":"latest","fork":"initial","createdAt":2}');
INSERT INTO "documents" VALUES(12,'"pi.provider"',0,'""','conversation',8,2,NULL,'{"id":12,"kind":"pi.provider","scope":{"kind":"conversation","conversationId":8},"history":"latest","fork":"initial","createdAt":2}');
INSERT INTO "documents" VALUES(13,'"pi.agent"',0,'""','conversation',8,2,NULL,'{"id":13,"kind":"pi.agent","scope":{"kind":"conversation","conversationId":8},"history":"rewindable","fork":"asOf","createdAt":2}');
INSERT INTO "documents" VALUES(15,'"pi.live"',0,'""','conversation',14,3,NULL,'{"id":15,"kind":"pi.live","scope":{"kind":"conversation","conversationId":14},"history":"latest","fork":"initial","createdAt":3}');
INSERT INTO "documents" VALUES(16,'"pi.inbox"',0,'""','conversation',14,3,NULL,'{"id":16,"kind":"pi.inbox","scope":{"kind":"conversation","conversationId":14},"history":"latest","fork":"initial","createdAt":3}');
INSERT INTO "documents" VALUES(17,'"pi.usage"',0,'""','conversation',14,3,NULL,'{"id":17,"kind":"pi.usage","scope":{"kind":"conversation","conversationId":14},"history":"latest","fork":"initial","createdAt":3}');
INSERT INTO "documents" VALUES(18,'"pi.provider"',0,'""','conversation',14,3,NULL,'{"id":18,"kind":"pi.provider","scope":{"kind":"conversation","conversationId":14},"history":"latest","fork":"initial","createdAt":3}');
INSERT INTO "documents" VALUES(19,'"pi.agent"',0,'""','conversation',14,3,NULL,'{"id":19,"kind":"pi.agent","scope":{"kind":"conversation","conversationId":14},"history":"rewindable","fork":"asOf","createdAt":3}');
INSERT INTO "documents" VALUES(20,'"hearth.meta"',0,'""','conversation',8,4,NULL,'{"id":20,"kind":"hearth.meta","scope":{"kind":"conversation","conversationId":8},"history":"latest","fork":"initial","createdAt":4}');
INSERT INTO "documents" VALUES(21,'"hearth.sessions"',0,'""','conversation',2,4,NULL,'{"id":21,"kind":"hearth.sessions","scope":{"kind":"conversation","conversationId":2},"history":"latest","fork":"initial","createdAt":4}');
INSERT INTO "documents" VALUES(22,'"hearth.questions"',0,'""','conversation',2,4,NULL,'{"id":22,"kind":"hearth.questions","scope":{"kind":"conversation","conversationId":2},"history":"latest","fork":"initial","createdAt":4}');
INSERT INTO "documents" VALUES(32,'"hearth.questions"',0,'""','conversation',8,11,NULL,'{"id":32,"kind":"hearth.questions","scope":{"kind":"conversation","conversationId":8},"history":"latest","fork":"initial","createdAt":11}');
CREATE TABLE durable_metadata (
			singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
			next_id TEXT NOT NULL,
			next_seq INTEGER NOT NULL
		) STRICT;
INSERT INTO "durable_metadata" VALUES(1,'35',14);
CREATE TABLE durable_schema (
			singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
			version INTEGER NOT NULL CHECK (version >= 0)
		) STRICT;
INSERT INTO "durable_schema" VALUES(1,2);
CREATE TABLE entries (
			id INTEGER PRIMARY KEY,
			conversation_id INTEGER NOT NULL,
			head INTEGER,
			commit_seq INTEGER NOT NULL,
			record TEXT NOT NULL CHECK (json_valid(record))
		) STRICT;
INSERT INTO "entries" VALUES(23,2,NULL,4,'{"kind":"pi.user","model":[{"role":"user","content":"Pick a color","timestamp":978307200000}],"id":23,"conversationId":2}');
INSERT INTO "entries" VALUES(24,2,NULL,4,'{"kind":"hearth.note","data":{"text":"Awaiting a color"},"id":24,"conversationId":2}');
INSERT INTO "entries" VALUES(25,14,NULL,4,'{"kind":"pi.user","model":[{"role":"user","timestamp":978307200000,"content":[{"type":"image","mimeType":"image/png","data":"AQID"}]}],"id":25,"conversationId":14}');
INSERT INTO "entries" VALUES(26,8,NULL,5,'{"model":[{"role":"user","content":"Choose a label","timestamp":978307200000}],"kind":"pi.user","id":26,"conversationId":8}');
INSERT INTO "entries" VALUES(29,8,NULL,7,'{"model":[{"role":"system","content":"","toolsAdded":[{"name":"ask","description":"Use explicit action=create to put a decision in the human Questions inbox and return immediately with its stable ID, not an answer. Continue independent work. action=list lists your question history; action=withdraw withdraws your own question with key and revision. Missing action is the legacy blocking ask. Never infer an answer.","parameters":{"type":"object","properties":{"action":{"type":"string","description":"create, list, or withdraw. Omitted means legacy blocking ask."},"question":{"type":"string","description":"The question to ask, one sentence."},"decision":{"type":"string"},"context":{"type":"string"},"recommendation":{"type":"string"},"source":{"type":"string"},"freeText":{"type":"boolean"},"key":{"type":"string"},"revision":{"type":"number"},"supersedes":{"type":"string"},"options":{"type":"array","items":{"type":"string"},"description":"Answer options the user can pick from, when the question has a fixed set."}},"additionalProperties":false}}],"timestamp":978307200000}],"kind":"pi.system","id":29,"conversationId":8,"byTaskId":28}');
INSERT INTO "entries" VALUES(30,8,NULL,8,'{"model":[{"role":"assistant","content":[{"type":"toolCall","id":"label-call","name":"ask","arguments":{"question":"Which synthetic label?"}}],"api":"faux-labels","provider":"faux","model":"faux-1","usage":{"input":0,"output":11,"cacheRead":0,"cacheWrite":259,"totalTokens":270,"cost":{"input":0,"output":0,"cacheRead":0,"cacheWrite":0,"total":0}},"stopReason":"toolUse","timestamp":978307200000,"durationMs":1,"thinkingLevel":"off"}],"kind":"pi.assistant","id":30,"conversationId":8,"byTaskId":28}');
CREATE TABLE record_ids (
			id INTEGER PRIMARY KEY,
			record_type TEXT NOT NULL CHECK (record_type IN ('conversation', 'entry', 'task', 'submission', 'document'))
		) STRICT;
INSERT INTO "record_ids" VALUES(2,'conversation');
INSERT INTO "record_ids" VALUES(3,'document');
INSERT INTO "record_ids" VALUES(4,'document');
INSERT INTO "record_ids" VALUES(5,'document');
INSERT INTO "record_ids" VALUES(6,'document');
INSERT INTO "record_ids" VALUES(7,'document');
INSERT INTO "record_ids" VALUES(8,'conversation');
INSERT INTO "record_ids" VALUES(9,'document');
INSERT INTO "record_ids" VALUES(10,'document');
INSERT INTO "record_ids" VALUES(11,'document');
INSERT INTO "record_ids" VALUES(12,'document');
INSERT INTO "record_ids" VALUES(13,'document');
INSERT INTO "record_ids" VALUES(14,'conversation');
INSERT INTO "record_ids" VALUES(15,'document');
INSERT INTO "record_ids" VALUES(16,'document');
INSERT INTO "record_ids" VALUES(17,'document');
INSERT INTO "record_ids" VALUES(18,'document');
INSERT INTO "record_ids" VALUES(19,'document');
INSERT INTO "record_ids" VALUES(20,'document');
INSERT INTO "record_ids" VALUES(21,'document');
INSERT INTO "record_ids" VALUES(22,'document');
INSERT INTO "record_ids" VALUES(23,'entry');
INSERT INTO "record_ids" VALUES(24,'entry');
INSERT INTO "record_ids" VALUES(25,'entry');
INSERT INTO "record_ids" VALUES(26,'entry');
INSERT INTO "record_ids" VALUES(27,'submission');
INSERT INTO "record_ids" VALUES(28,'task');
INSERT INTO "record_ids" VALUES(29,'entry');
INSERT INTO "record_ids" VALUES(30,'entry');
INSERT INTO "record_ids" VALUES(31,'task');
INSERT INTO "record_ids" VALUES(32,'document');
INSERT INTO "record_ids" VALUES(33,'submission');
INSERT INTO "record_ids" VALUES(34,'submission');
CREATE TABLE submissions (
			id INTEGER PRIMARY KEY,
			conversation_id INTEGER NOT NULL,
			request_id TEXT,
			status TEXT NOT NULL CHECK (status IN ('queued', 'placed', 'done', 'unanswered')),
			record TEXT NOT NULL CHECK (json_valid(record))
		) STRICT;
INSERT INTO "submissions" VALUES(27,8,'"brief"','placed','{"conversationId":8,"requestId":"brief","type":"input","status":"placed","entry":26,"id":27}');
INSERT INTO "submissions" VALUES(33,8,'"steer"','queued','{"conversationId":8,"requestId":"steer","type":"input","status":"queued","id":33}');
INSERT INTO "submissions" VALUES(34,8,'"follow-up"','queued','{"conversationId":8,"requestId":"follow-up","type":"input","status":"queued","id":34}');
CREATE TABLE "tasks" (
			id INTEGER PRIMARY KEY,
			conversation_id INTEGER NOT NULL,
			kind TEXT NOT NULL,
			status TEXT NOT NULL CHECK (status IN ('pending', 'running', 'waiting', 'sleeping', 'completing', 'terminal')),
			abort_requested INTEGER NOT NULL CHECK (abort_requested IN (0, 1)),
			background INTEGER NOT NULL CHECK (background IN (0, 1)),
			record TEXT NOT NULL CHECK (json_valid(record))
		) STRICT;
INSERT INTO "tasks" VALUES(28,8,'"pi.generation"','waiting',0,0,'{"id":28,"conversationId":8,"kind":"pi.generation","version":2,"input":{},"background":false,"abortRequested":false,"state":{"status":"waiting","checkpoint":{"phase":"tools","assistant":30,"tools":[31],"pending":[]},"on":[31],"policy":"allSettled"},"startedAt":978307200000}');
INSERT INTO "tasks" VALUES(31,8,'"pi.tool"','running',0,0,'{"id":31,"conversationId":8,"kind":"pi.tool","version":3,"input":{"kind":"model","assistant":30,"callId":"label-call"},"owner":28,"background":false,"abortRequested":false,"state":{"status":"running","checkpoint":{"phase":"execute","arguments":{"question":"Which synthetic label?"},"replay":"safe"}},"startedAt":978307200000}');
CREATE INDEX conversations_by_owner_conversation ON conversations (owner_conversation_id, id);
CREATE INDEX conversations_by_owner_task ON conversations (owner_task_id, id);
CREATE INDEX entries_by_conversation ON entries (conversation_id, id DESC);
CREATE INDEX entry_heads_by_conversation ON entries (conversation_id, id DESC) WHERE head IS NOT NULL;
CREATE INDEX submissions_by_request ON submissions (conversation_id, request_id);
CREATE INDEX submissions_by_conversation ON submissions (conversation_id, id);
CREATE INDEX submissions_by_status ON submissions (status, id);
CREATE INDEX documents_by_address
			ON documents (kind, scope_kind, owner_id, family, key_value, created_at DESC, retired_at);
CREATE INDEX documents_by_scope ON documents (scope_kind, owner_id, id);
CREATE INDEX documents_by_scope_kind ON documents (scope_kind, owner_id, kind, id);
CREATE INDEX document_revisions_by_kind ON document_revisions (document_id, kind, seq DESC);
CREATE INDEX tasks_by_status ON tasks (status, id);
CREATE INDEX tasks_by_conversation ON tasks (conversation_id, id);
CREATE INDEX tasks_by_kind ON tasks (kind, id);
CREATE INDEX tasks_by_abort_requested ON tasks (abort_requested, id);
CREATE INDEX tasks_by_background ON tasks (background, id);
COMMIT;
