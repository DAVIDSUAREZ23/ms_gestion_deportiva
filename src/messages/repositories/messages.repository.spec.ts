import { Repository } from 'typeorm';
import { Message } from '../entities/message.entity';
import { MessagesRepository } from './messages.repository';

describe('MessagesRepository', () => {
  it('loads sender and conversation when fetching a page of messages', async () => {
    const older = Object.assign(new Message(), { id: 1 });
    const newer = Object.assign(new Message(), { id: 2 });
    const find = jest.fn().mockResolvedValue([newer, older]);
    const repository = new MessagesRepository({ find } as unknown as Repository<Message>);

    const result = await repository.findPage(5, undefined, 30);

    expect(find).toHaveBeenCalledWith({
      where: { conversation: { id: 5 } },
      relations: { conversation: true, sender: true },
      order: { id: 'DESC' },
      take: 30,
    });
    expect(result).toEqual([older, newer]);
  });
});
