import type { ICredentialType, INodeProperties } from 'n8n-workflow';

export class EasyPostApi implements ICredentialType {
	name = 'easyPostApi';

	displayName = 'EasyPost API';

	documentationUrl = 'easypost';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			required: true,
			description: 'Your EasyPost API Key (use test or production key)',
		},
		{
			displayName: 'Environment',
			name: 'environment',
			type: 'options',
			options: [
				{
					name: 'Production',
					value: 'production',
				},
				{
					name: 'Test',
					value: 'test',
				},
			],
			default: 'test',
			description: 'The environment to use',
		},
	];
}
